from sqlalchemy.dialects.postgresql import insert
from app.models.email_outbox import EmailOutbox


def queue_reminder_email(
    db,
    reminder,
    recipient,
    medication_name,
    dosage,
    reminder_time
):
    statement = (
        insert(EmailOutbox)
        .values(
            reminder_id=reminder.reminder_id,
            recipient=recipient,
            medication_name=medication_name,
            dosage=dosage,
            reminder_time=reminder_time,
            status="Pending",
            attempts=0
        )
        .on_conflict_do_nothing(
            index_elements=["reminder_id"]
        )
        .returning(EmailOutbox.outbox_id)
    )

    outbox_id = db.execute(statement).scalar_one_or_none()

    if outbox_id is not None:
        return db.get(EmailOutbox, outbox_id), True

    existing = db.query(EmailOutbox).filter(
        EmailOutbox.reminder_id == reminder.reminder_id
    ).one()

    return existing, False