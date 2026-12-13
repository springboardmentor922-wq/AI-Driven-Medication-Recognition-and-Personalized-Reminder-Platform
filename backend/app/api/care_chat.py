from datetime import datetime, timezone

from fastapi import (
    APIRouter, Depends, HTTPException, Query, status,
    WebSocket, WebSocketDisconnect,
)
from sqlalchemy.orm import Session
from jose import JWTError, jwt

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import SessionLocal, get_db
from app.models import (
    CaregiverPatientAssignment,
    CaregiverProfile,
    PatientProfile,
    User,
)
from app.models.care_chat import CareChatConversation, CareChatMessage
from app.services.care_chat_socket import manager
from app.schemas.care_chat import (
    CareChatConversationResponse,
    CareChatMessageCreate,
    CareChatMessageResponse,
)

router = APIRouter(prefix="/api/care-chat", tags=["Care Chat"])


def _get_profile_context(db: Session, user: User):
    if user.role == "patient":
        profile = db.query(PatientProfile).filter(
            PatientProfile.user_id == user.id
        ).first()
        if profile is None:
            raise HTTPException(404, "Patient profile not found.")
        return "patient", profile.id

    if user.role == "caregiver":
        profile = db.query(CaregiverProfile).filter(
            CaregiverProfile.user_id == user.id
        ).first()
        if profile is None:
            raise HTTPException(404, "Caregiver profile not found.")
        return "caregiver", profile.id

    raise HTTPException(403, "Only patients and caregivers can use Care Chat.")


def _get_accessible_conversation(db: Session, user: User, conversation_id: int):
    role, profile_id = _get_profile_context(db, user)

    conversation = db.query(CareChatConversation).filter(
        CareChatConversation.id == conversation_id
    ).first()

    if conversation is None:
        raise HTTPException(404, "Conversation not found.")

    if role == "patient":
        assignment_filter = (
            CaregiverPatientAssignment.patient_profile_id == profile_id,
            CaregiverPatientAssignment.caregiver_profile_id == conversation.caregiver_profile_id,
        )
    else:
        assignment_filter = (
            CaregiverPatientAssignment.caregiver_profile_id == profile_id,
            CaregiverPatientAssignment.patient_profile_id == conversation.patient_profile_id,
        )

    assignment = db.query(CaregiverPatientAssignment).filter(
        *assignment_filter
    ).first()

    if assignment is None:
        raise HTTPException(404, "Conversation not found.")

    return conversation


@router.get("/conversations", response_model=list[CareChatConversationResponse])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    role, profile_id = _get_profile_context(db, current_user)

    if role == "patient":
        assignments = (
            db.query(CaregiverPatientAssignment, CaregiverProfile, User)
            .join(CaregiverProfile, CaregiverProfile.id == CaregiverPatientAssignment.caregiver_profile_id)
            .join(User, User.id == CaregiverProfile.user_id)
            .filter(
                CaregiverPatientAssignment.patient_profile_id == profile_id,
                User.role == "caregiver",
                User.is_active.is_(True),
            )
            .all()
        )
        pair = lambda row: (profile_id, row[1].id)
        participant = lambda row: (row[1].full_name, "caregiver")
    else:
        assignments = (
            db.query(CaregiverPatientAssignment, PatientProfile, User)
            .join(PatientProfile, PatientProfile.id == CaregiverPatientAssignment.patient_profile_id)
            .join(User, User.id == PatientProfile.user_id)
            .filter(
                CaregiverPatientAssignment.caregiver_profile_id == profile_id,
                User.role == "patient",
                User.is_active.is_(True),
            )
            .all()
        )
        pair = lambda row: (row[1].id, profile_id)
        participant = lambda row: (row[1].full_name, "patient")

    conversations = []
    participant_info = {}

    for row in assignments:
        patient_id, caregiver_id = pair(row)
        conversation = db.query(CareChatConversation).filter(
            CareChatConversation.patient_profile_id == patient_id,
            CareChatConversation.caregiver_profile_id == caregiver_id,
        ).first()

        if conversation is None:
            conversation = CareChatConversation(
                patient_profile_id=patient_id,
                caregiver_profile_id=caregiver_id,
            )
            db.add(conversation)
            db.flush()

        conversations.append(conversation)
        participant_info[conversation.id] = participant(row)

    if conversations:
        db.commit()
        for conversation in conversations:
            db.refresh(conversation)

    conversations.sort(
        key=lambda item: (
            item.last_message_at is not None,
            item.last_message_at or item.created_at,
            item.id,
        ),
        reverse=True,
    )

    results = []

    for conversation in conversations:
        last_message = (
            db.query(CareChatMessage)
            .filter(CareChatMessage.conversation_id == conversation.id)
            .order_by(CareChatMessage.created_at.desc(), CareChatMessage.id.desc())
            .first()
        )

        unread_count = db.query(CareChatMessage).filter(
            CareChatMessage.conversation_id == conversation.id,
            CareChatMessage.sender_user_id != current_user.id,
            CareChatMessage.read_at.is_(None),
        ).count()

        name, participant_role = participant_info[conversation.id]

        results.append(CareChatConversationResponse(
            id=conversation.id,
            participant_name=name,
            participant_role=participant_role,
            last_message=last_message.content if last_message else None,
            last_message_at=conversation.last_message_at or (
                last_message.created_at if last_message else None
            ),
            unread_count=unread_count,
        ))

    return results


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=list[CareChatMessageResponse],
)
def list_messages(
    conversation_id: int,
    limit: int = Query(default=50, ge=1, le=100),
    before_id: int | None = Query(default=None, gt=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation = _get_accessible_conversation(db, current_user, conversation_id)
    query = db.query(CareChatMessage).filter(
        CareChatMessage.conversation_id == conversation.id
    )

    if before_id is not None:
        query = query.filter(CareChatMessage.id < before_id)

    messages = query.order_by(CareChatMessage.id.desc()).limit(limit).all()
    messages.reverse()
    return messages


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=CareChatMessageResponse,
    status_code=status.HTTP_201_CREATED,
)
def send_message(
    conversation_id: int,
    payload: CareChatMessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation = _get_accessible_conversation(db, current_user, conversation_id)

    message = CareChatMessage(
        conversation_id=conversation.id,
        sender_user_id=current_user.id,
        content=payload.content,
    )
    conversation.last_message_at = datetime.now(timezone.utc)

    db.add(message)
    db.commit()
    db.refresh(message)
    return message


@router.post("/conversations/{conversation_id}/read")
async def mark_conversation_read(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conversation = _get_accessible_conversation(db, current_user, conversation_id)
    now = datetime.now(timezone.utc)

    updated = db.query(CareChatMessage).filter(
        CareChatMessage.conversation_id == conversation.id,
        CareChatMessage.sender_user_id != current_user.id,
        CareChatMessage.read_at.is_(None),
    ).update(
        {CareChatMessage.read_at: now},
        synchronize_session=False,
    )

    db.commit()

    if updated:
        await manager.broadcast(conversation.id, {
            "type": "read",
            "conversation_id": conversation.id,
            "reader_user_id": current_user.id,
            "read_at": now.isoformat(),
        })

    return {
        "conversation_id": conversation.id,
        "marked_read": updated,
        "read_at": now,
    }


@router.websocket("/ws/{conversation_id}")
async def care_chat_websocket(
    websocket: WebSocket,
    conversation_id: int,
):
    """
    Authenticated real-time messaging for one patient-caregiver conversation.

    The JWT is supplied through the WebSocket query parameter:
    ?token=<access_token>
    """

    await websocket.accept()

    token = websocket.query_params.get("token")

    if not token:
        await websocket.close(code=1008, reason="Authentication required.")
        return

    # Authenticate the connection using the existing JWT configuration.
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )

        user_id = payload.get("sub")

        if user_id is None:
            raise ValueError("Missing user identifier.")

        user_id = int(user_id)

    except (JWTError, ValueError, TypeError):
        await websocket.close(code=1008, reason="Invalid authentication.")
        return

    # Verify the account and conversation assignment before joining.
    with SessionLocal() as db:
        user = db.query(User).filter(User.id == user_id).first()

        if user is None or not user.is_active:
            await websocket.close(code=1008, reason="Account unavailable.")
            return

        try:
            _get_accessible_conversation(db, user, conversation_id)
        except HTTPException:
            await websocket.close(
                code=1008,
                reason="Conversation access denied.",
            )
            return

    await manager.connect(conversation_id, websocket)

    try:
        while True:
            data = await websocket.receive_json()

            if not isinstance(data, dict):
                await websocket.send_json({
                    "type": "error",
                    "detail": "Invalid message format.",
                })
                continue

            if data.get("type") != "message":
                await websocket.send_json({
                    "type": "error",
                    "detail": "Unsupported event type.",
                })
                continue

            content = data.get("content")

            if not isinstance(content, str):
                await websocket.send_json({
                    "type": "error",
                    "detail": "Message content must be text.",
                })
                continue

            content = content.strip()

            if not content:
                await websocket.send_json({
                    "type": "error",
                    "detail": "Message cannot be empty.",
                })
                continue

            if len(content) > 4000:
                await websocket.send_json({
                    "type": "error",
                    "detail": "Message cannot exceed 4000 characters.",
                })
                continue

            # Revalidate account and assignment before every message.
            with SessionLocal() as db:
                user = db.query(User).filter(
                    User.id == user_id
                ).first()

                if user is None or not user.is_active:
                    await websocket.close(
                        code=1008,
                        reason="Account unavailable.",
                    )
                    break

                try:
                    conversation = _get_accessible_conversation(
                        db, user, conversation_id
                    )
                except HTTPException:
                    await websocket.close(
                        code=1008,
                        reason="Conversation access revoked.",
                    )
                    break

                message = CareChatMessage(
                    conversation_id=conversation.id,
                    sender_user_id=user.id,
                    content=content,
                )

                conversation.last_message_at = datetime.now(timezone.utc)

                try:
                    db.add(message)
                    db.commit()
                    db.refresh(message)

                    event = {
                        "type": "message",
                        "id": message.id,
                        "conversation_id": message.conversation_id,
                        "sender_user_id": message.sender_user_id,
                        "content": message.content,
                        "created_at": message.created_at.isoformat(),
                        "read_at": (
                            message.read_at.isoformat()
                            if message.read_at else None
                        ),
                    }

                except Exception:
                    db.rollback()
                    await websocket.send_json({
                        "type": "error",
                        "detail": "Message could not be saved.",
                    })
                    continue

            # Deliver the saved message to both connected participants.
            await manager.broadcast(conversation_id, event)

    except WebSocketDisconnect:
        pass

    finally:
        await manager.disconnect(conversation_id, websocket)
