import logging
import smtplib
import time

from sqlalchemy import select

from app.core.config import SCHEDULER_POLL_SECONDS
from app.database.connection import SessionLocal
from app.models.user import User
from app.services.medications import send_due_reminder_emails, sync_today_reminders

logger = logging.getLogger("pillsync.scheduler")


def run_once() -> None:
    with SessionLocal() as db:
        patient_ids = list(
            db.scalars(
                select(User.id).where(User.role == "patient", User.is_active.is_(True))
            ).all()
        )
        sync_today_reminders(db, patient_ids)
        try:
            sent = send_due_reminder_emails(db)
        except (smtplib.SMTPException, OSError):
            logger.exception("Email reminder delivery failed")
        else:
            if sent:
                logger.info("Delivered %s email reminder(s)", sent)


def main() -> None:
    logging.basicConfig(level=logging.INFO)
    while True:
        run_once()
        time.sleep(SCHEDULER_POLL_SECONDS)


if __name__ == "__main__":
    main()
