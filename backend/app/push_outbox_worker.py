from datetime import datetime, timedelta, timezone

from sqlalchemy import or_, func
from app.database import SessionLocal
from app.models.push_outbox import PushOutbox
from app.push_service import send_user_push

MAX_ATTEMPTS = 3
RETRY_SECONDS = 30
LEASE_SECONDS = 300


def claim_push(db, push_id):
    now = datetime.now(timezone.utc)
    expired = now - timedelta(seconds=LEASE_SECONDS)

    row = db.query(PushOutbox).filter(
        PushOutbox.push_id == push_id,
        PushOutbox.attempts < MAX_ATTEMPTS,
        or_(
            (PushOutbox.status == "Pending") &
            or_(PushOutbox.next_attempt_at.is_(None),
                PushOutbox.next_attempt_at <= now),
            (PushOutbox.status == "Sending") &
            (PushOutbox.claimed_at <= expired),
        )
    ).with_for_update(skip_locked=True).first()

    if row is None:
        db.rollback()
        return None

    row.status = "Sending"
    row.attempts += 1
    row.claimed_at = now
    row.next_attempt_at = None
    claim = (row.push_id, row.attempts)
    db.commit()
    return claim


def finish_push(db, push_id, attempt, error=None):
    row = db.query(PushOutbox).filter(
        PushOutbox.push_id == push_id,
        PushOutbox.status == "Sending",
        PushOutbox.attempts == attempt,
    ).with_for_update().first()

    if row is None:
        db.rollback()
        return False

    now = datetime.now(timezone.utc)
    row.claimed_at = None

    if error is None:
        row.status = "Sent"
        row.sent_at = now
        row.last_error = None
    else:
        row.last_error = type(error).__name__
        if row.attempts >= MAX_ATTEMPTS:
            row.status = "Failed"
        else:
            row.status = "Pending"
            row.next_attempt_at = now + timedelta(
                seconds=RETRY_SECONDS * row.attempts
            )

    db.commit()
    return True


def deliver_push(db, push_id, sender):
    claim = claim_push(db, push_id)
    if claim is None:
        return False

    push_id, attempt = claim
    row = db.get(PushOutbox, push_id)

    try:
        accepted = sender(db, row.user_id, row.title, row.message)
        if not accepted:
            raise RuntimeError("No Firebase messages accepted")
    except Exception as error:
        finish_push(db, push_id, attempt, error)
        return False

    return finish_push(db, push_id, attempt)


def process_pending_pushes():
    now = datetime.now(timezone.utc)
    expired = now - timedelta(seconds=LEASE_SECONDS)

    with SessionLocal() as db:
        # Final abandoned attempts cannot be reclaimed indefinitely.
        db.query(PushOutbox).filter(
            PushOutbox.status == "Sending",
            PushOutbox.attempts >= MAX_ATTEMPTS,
            PushOutbox.claimed_at <= expired,
        ).update({
            PushOutbox.status: "Failed",
            PushOutbox.claimed_at: None,
            PushOutbox.last_error: "LeaseExpired",
        }, synchronize_session=False)
        db.commit()

        ids = [
            row[0] for row in db.query(PushOutbox.push_id)
            .filter(
                PushOutbox.attempts < MAX_ATTEMPTS,
                or_(
                    (PushOutbox.status == "Pending") &
                    or_(PushOutbox.next_attempt_at.is_(None),
                        PushOutbox.next_attempt_at <= func.now()),
                    (PushOutbox.status == "Sending") &
                    (PushOutbox.claimed_at <= expired),
                ),
            )
            .order_by(PushOutbox.push_id)
            .limit(50).all()
        ]

    for push_id in ids:
        with SessionLocal() as db:
            deliver_push(db, push_id, send_user_push)
