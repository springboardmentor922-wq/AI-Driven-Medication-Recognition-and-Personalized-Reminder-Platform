from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_role
from app.core.database import get_db
from app.models import User
from app.models.support_ticket import SupportTicket
from app.schemas.support_ticket import (
    SupportTicketCreate,
    SupportTicketResponse,
    SupportTicketUpdate,
)

router = APIRouter(tags=["Support Center"])

require_admin = require_role("admin")


def serialize_ticket(ticket, user_email=None):
    return {
        "id": ticket.id,
        "user_id": ticket.user_id,
        "user_email": user_email,
        "subject": ticket.subject,
        "description": ticket.description,
        "category": ticket.category,
        "priority": ticket.priority,
        "status": ticket.status,
        "admin_response": ticket.admin_response,
        "responded_by_admin_id": ticket.responded_by_admin_id,
        "responded_at": ticket.responded_at,
        "created_at": ticket.created_at,
        "updated_at": ticket.updated_at,
    }


@router.post(
    "/api/support/tickets",
    response_model=SupportTicketResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_support_ticket(
    payload: SupportTicketCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("patient", "caregiver"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patients and caregivers can submit support tickets.",
        )

    ticket = SupportTicket(
        user_id=current_user.id,
        subject=payload.subject.strip(),
        description=payload.description.strip(),
        category=payload.category,
        priority=payload.priority,
        status="open",
    )

    db.add(ticket)
    db.commit()
    db.refresh(ticket)

    return serialize_ticket(ticket, current_user.email)


@router.get(
    "/api/support/tickets/mine",
    response_model=list[SupportTicketResponse],
)
def list_my_support_tickets(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.role not in ("patient", "caregiver"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patients and caregivers can view user support tickets.",
        )

    tickets = (
        db.query(SupportTicket)
        .filter(SupportTicket.user_id == current_user.id)
        .order_by(SupportTicket.created_at.desc(), SupportTicket.id.desc())
        .all()
    )

    return [
        serialize_ticket(ticket, current_user.email)
        for ticket in tickets
    ]


@router.get(
    "/api/admin/support/tickets",
)
def list_all_support_tickets(
    ticket_status: str | None = Query(
        default=None,
        alias="status",
        pattern="^(open|in_progress|resolved|closed)$",
    ),
    search: str | None = Query(default=None, max_length=160),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = (
        db.query(SupportTicket, User.email)
        .join(User, User.id == SupportTicket.user_id)
    )

    if ticket_status:
        query = query.filter(SupportTicket.status == ticket_status)

    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            SupportTicket.subject.ilike(term)
            | SupportTicket.description.ilike(term)
            | User.email.ilike(term)
        )

    total = query.with_entities(
        func.count(SupportTicket.id)
    ).scalar() or 0

    rows = (
        query
        .order_by(
            SupportTicket.created_at.desc(),
            SupportTicket.id.desc(),
        )
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    return {
        "items": [
            serialize_ticket(ticket, email)
            for ticket, email in rows
        ],
        "pagination": {
            "page": page,
            "limit": limit,
            "total": total,
            "pages": (total + limit - 1) // limit,
        },
    }


@router.patch(
    "/api/admin/support/tickets/{ticket_id}",
    response_model=SupportTicketResponse,
)
def update_support_ticket(
    ticket_id: int,
    payload: SupportTicketUpdate,
    current_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    fields = payload.model_fields_set

    if not fields:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide a status or admin response to update.",
        )

    ticket = (
        db.query(SupportTicket)
        .filter(SupportTicket.id == ticket_id)
        .with_for_update()
        .first()
    )

    if ticket is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Support ticket not found.",
        )

    if "status" in fields and payload.status is not None:
        ticket.status = payload.status

    if "admin_response" in fields:
        response_text = (
            payload.admin_response.strip()
            if payload.admin_response is not None
            else None
        )

        ticket.admin_response = response_text or None

        if response_text:
            ticket.responded_by_admin_id = current_user.id
            ticket.responded_at = func.now()
        else:
            ticket.responded_by_admin_id = None
            ticket.responded_at = None

    db.commit()
    db.refresh(ticket)

    user_email = (
        db.query(User.email)
        .filter(User.id == ticket.user_id)
        .scalar()
    )

    return serialize_ticket(ticket, user_email)
