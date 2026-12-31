from sqlalchemy.dialects.postgresql import insert
from app.models.push_outbox import PushOutbox


def queue_reminder_push(db, reminder_id, user_id, title, message):
    stmt = (
        insert(PushOutbox)
        .values(
            reminder_id=reminder_id,
            user_id=user_id,
            title=title,
            message=message,
            status="Pending",
            attempts=0,
        )
        .on_conflict_do_nothing(
            index_elements=["reminder_id"]
        )
        .returning(PushOutbox.push_id)
    )

    return db.execute(stmt).scalar_one_or_none()
def queue_refill_push(
    db,
    refill_alert_key: str,
    user_id: int,
    title: str,
    message: str,
):
    stmt = (
        insert(PushOutbox)
        .values(
            reminder_id=None,
            refill_alert_key=refill_alert_key,
            user_id=user_id,
            title=title,
            message=message,
            status="Pending",
            attempts=0,
        )
        .on_conflict_do_nothing(
            index_elements=["refill_alert_key"]
        )
        .returning(PushOutbox.push_id)
    )

    return db.execute(stmt).scalar_one_or_none()
