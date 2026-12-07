"""
Email endpoint for PillSync reminders.

Add to your FastAPI backend, either:
  - in main.py:   from email_endpoint import router as email_router
                  app.include_router(email_router)
  - or copy the route below onto your existing `app`.

Set these environment variables before starting uvicorn
(for Gmail, create an "App password" under Google Account > Security > 2-Step Verification):

  SMTP_HOST=smtp.gmail.com
  SMTP_PORT=587
  SMTP_USER=yourname@gmail.com
  SMTP_PASS=your-16-char-app-password
  SMTP_FROM=PillSync <yourname@gmail.com>     (optional, defaults to SMTP_USER)
"""
import os
import smtplib
from email.message import EmailMessage
from typing import Union

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

# Read SMTP_* settings from backend/.env if python-dotenv is installed
try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass

router = APIRouter()


class EmailAlert(BaseModel):
    user_id: Union[int, str]
    to: str
    subject: str
    body: str


@router.post("/notifications/email")
def send_email_alert(alert: EmailAlert):
    host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    port = int(os.getenv("SMTP_PORT", "587"))
    user = os.getenv("SMTP_USER")
    password = os.getenv("SMTP_PASS")
    if not user or not password:
        raise HTTPException(status_code=500, detail="SMTP_USER / SMTP_PASS are not set")

    msg = EmailMessage()
    msg["From"] = os.getenv("SMTP_FROM", user)
    msg["To"] = alert.to
    msg["Subject"] = alert.subject
    msg.set_content(alert.body)
    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=15) as server:
                server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=15) as server:
                server.starttls()
                server.login(user, password)
                server.send_message(msg)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not send email: {exc}")

    return {"ok": True}
