
import os
from dotenv import load_dotenv
from fastapi_mail import FastMail, MessageSchema, ConnectionConfig, MessageType

load_dotenv()

mail_config = ConnectionConfig(
    MAIL_USERNAME=os.getenv("MAIL_USERNAME"),
    MAIL_PASSWORD=os.getenv("MAIL_PASSWORD"),
    MAIL_FROM=os.getenv("MAIL_FROM"),
    MAIL_PORT=587,
    MAIL_SERVER="smtp.gmail.com",
    MAIL_STARTTLS=True,
    MAIL_SSL_TLS=False,
    USE_CREDENTIALS=True,
    VALIDATE_CERTS=True
)

async def send_medication_email(
    recipient: str,
    medication_name: str,
    dosage: str,
    reminder_time: str
):
    message = MessageSchema(
        subject="PillSync Medication Reminder",
        recipients=[recipient],
        body=(
            f"Hello!\n\n"
            f"This is your PillSync medication reminder.\n\n"
            f"Medication: {medication_name}\n"
            f"Dosage: {dosage}\n"
            f"Scheduled time: {reminder_time}\n\n"
            f"Please follow your prescribed medication instructions.\n\n"
            f"Regards,\nPillSync"
        ),
        subtype=MessageType.plain
    )

    mailer = FastMail(mail_config)
    await mailer.send_message(message)
