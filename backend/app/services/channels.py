"""Optional extra channels: email (SendGrid or any SMTP server such as Gmail) and SMS (Twilio).
Each one is off until its keys are set, and the admin can switch each one off in Settings.
Failures are logged and never stop a reminder from being created."""
import logging
import re
import smtplib
from email.message import EmailMessage

import httpx

from .. import config
from . import runtime

log = logging.getLogger("pillsync.channels")
TIMEOUT = 8.0


def email_enabled() -> bool:
    return bool(config.SENDGRID_API_KEY and config.SENDGRID_FROM_EMAIL)


def smtp_enabled() -> bool:
    return bool(config.SMTP_HOST and config.SMTP_USER and config.SMTP_PASSWORD)


def email_configured() -> bool:
    return email_enabled() or smtp_enabled()


def sms_enabled() -> bool:
    return bool(config.TWILIO_ACCOUNT_SID and config.TWILIO_AUTH_TOKEN and config.TWILIO_FROM_NUMBER)


def _send_smtp(to_email: str, subject: str, body: str) -> tuple[str, str]:
    msg = EmailMessage()
    msg["From"] = f"PillSync <{config.SMTP_FROM or config.SMTP_USER}>"
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=TIMEOUT) as server:
            server.starttls()
            server.login(config.SMTP_USER, config.SMTP_PASSWORD.replace(" ", ""))
            server.send_message(msg)
        return "sent", ""
    except smtplib.SMTPAuthenticationError:
        log.warning("SMTP login rejected")
        return "failed", "The mail server rejected the login. For Gmail use a 16-letter App Password (Google Account > Security > App passwords), not your normal password."
    except Exception as exc:
        log.warning("SMTP email failed: %s", exc)
        return "failed", f"Could not send through {config.SMTP_HOST}: {exc}"


def email_status(to_email: str | None, subject: str, body: str) -> tuple[str, str]:
    """Returns (sent | failed | skipped, detail). Uses SendGrid if set up, otherwise SMTP."""
    if not runtime.flag("channel_email"):
        return "skipped", "Email is switched off by the administrator."
    if not to_email:
        return "skipped", "There is no email address for this account."
    if not email_configured():
        return "skipped", "Email is not set up on the server (add the SMTP_* or SENDGRID_* lines to backend/.env)."
    if not email_enabled():
        return _send_smtp(to_email, subject, body)
    try:
        r = httpx.post(
            "https://api.sendgrid.com/v3/mail/send",
            headers={"Authorization": f"Bearer {config.SENDGRID_API_KEY}"},
            json={
                "personalizations": [{"to": [{"email": to_email}]}],
                "from": {"email": config.SENDGRID_FROM_EMAIL, "name": "PillSync"},
                "subject": subject,
                "content": [{"type": "text/plain", "value": body}],
            },
            timeout=TIMEOUT,
        )
        r.raise_for_status()
        return "sent", ""
    except Exception as exc:
        log.warning("SendGrid email failed: %s", exc)
        return "failed", f"SendGrid refused the message: {exc}"


def sms_status(to_number: str | None, body: str) -> tuple[str, str]:
    """Returns (sent | failed | skipped, detail). The number must include the country code, e.g. +919876543210."""
    if not runtime.flag("channel_sms"):
        return "skipped", "SMS is switched off by the administrator."
    if not to_number:
        return "skipped", "There is no phone number on this profile."
    if not sms_enabled():
        return "skipped", "SMS is not set up on the server (add the TWILIO_* lines to backend/.env)."
    number = re.sub(r"[\s\-()]", "", to_number)
    if not re.fullmatch(r"\+\d{8,15}", number):
        return "skipped", "The phone number needs the country code, for example +919876543210."
    try:
        r = httpx.post(
            f"https://api.twilio.com/2010-04-01/Accounts/{config.TWILIO_ACCOUNT_SID}/Messages.json",
            auth=(config.TWILIO_ACCOUNT_SID, config.TWILIO_AUTH_TOKEN),
            data={"To": number, "From": config.TWILIO_FROM_NUMBER, "Body": body},
            timeout=TIMEOUT,
        )
        r.raise_for_status()
        return "sent", ""
    except Exception as exc:
        log.warning("Twilio SMS failed: %s", exc)
        return "failed", f"Twilio refused the message: {exc}"


def send_email(to_email: str | None, subject: str, body: str) -> str:
    return email_status(to_email, subject, body)[0]


def send_sms(to_number: str | None, body: str) -> str:
    return sms_status(to_number, body)[0]
