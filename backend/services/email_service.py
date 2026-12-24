
import os
import smtplib
from email.message import EmailMessage


def send_email_notification(
    recipient_email: str,
    subject: str,
    body: str
):
    """
    Send a PillSync email notification using Gmail SMTP.
    """

    smtp_email = os.getenv("SMTP_EMAIL")
    smtp_password = os.getenv("SMTP_APP_PASSWORD")
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "465"))

    if not smtp_email or not smtp_password:
        return {
            "success": False,
            "message": "Email SMTP configuration is missing."
        }

    if not recipient_email:
        return {
            "success": False,
            "message": "Recipient email address is missing."
        }

    message = EmailMessage()
    message["From"] = smtp_email
    message["To"] = recipient_email
    message["Subject"] = subject
    message.set_content(body)

    try:
        with smtplib.SMTP_SSL(
            smtp_host,
            smtp_port,
            timeout=15
        ) as server:
            server.login(smtp_email, smtp_password)
            server.send_message(message)

        return {
            "success": True,
            "message": "Email notification sent successfully."
        }

    except Exception as error:
        print(f"[PillSync Email] Delivery failed: {error}")

        return {
            "success": False,
            "message": "Email notification delivery failed."
        }
