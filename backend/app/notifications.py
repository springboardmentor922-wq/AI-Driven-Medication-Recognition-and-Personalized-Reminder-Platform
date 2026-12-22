"""Email and SMS senders. All settings come from environment variables / .env."""
import base64
import json
import os
import smtplib
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage
from pathlib import Path

try:
    from dotenv import load_dotenv

    here = Path(__file__).resolve().parent
    for folder in (Path.cwd(), here, here.parent):
        load_dotenv(folder / ".env")
except ImportError:
    pass


def env(name, default=""):
    return os.getenv(name, default).strip()


def email_configured():
    return bool(env("SMTP_USER") and env("SMTP_PASS"))


def sms_provider():
    chosen = env("SMS_PROVIDER").lower()
    if chosen:
        return chosen
    if env("FAST2SMS_API_KEY"):
        return "fast2sms"
    if env("TEXTBEE_API_KEY"):
        return "textbee"
    if env("TWILIO_ACCOUNT_SID"):
        return "twilio"
    return ""


def sms_configured():
    provider = sms_provider()
    if provider == "fast2sms":
        return bool(env("FAST2SMS_API_KEY"))
    if provider == "textbee":
        return bool(env("TEXTBEE_API_KEY"))
    if provider == "twilio":
        return bool(env("TWILIO_ACCOUNT_SID") and env("TWILIO_AUTH_TOKEN") and env("TWILIO_FROM"))
    return provider == "console"


def normalise_phone(raw):
    """'98765 43210' -> '+919876543210'. Returns None if it is not a phone number."""
    if not raw:
        return None
    number = "".join(c for c in raw if c.isdigit() or c == "+")
    code = env("SMS_DEFAULT_COUNTRY_CODE", "+91")
    if not number.startswith("+"):
        digits = number.lstrip("0")
        if len(digits) == 10:
            number = code + digits
        else:
            number = "+" + digits
    return number if number[1:].isdigit() and 11 <= len(number) <= 16 else None


def send_email(to, subject, body):
    if not email_configured():
        raise RuntimeError("Email is not set up: add SMTP_USER and SMTP_PASS to .env")
    host = env("SMTP_HOST", "smtp.gmail.com")
    port = int(env("SMTP_PORT", "587"))
    user = env("SMTP_USER")
    password = env("SMTP_PASS").replace(" ", "")   # Gmail shows app passwords with spaces

    msg = EmailMessage()
    msg["From"] = env("SMTP_FROM") or user
    msg["To"] = to
    msg["Subject"] = subject.replace("\r", " ").replace("\n", " ")
    msg.set_content(body)

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=15) as server:
            server.login(user, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=15) as server:
            if env("SMTP_STARTTLS", "1") != "0":
                server.starttls()
            server.login(user, password)
            server.send_message(msg)


def _post(url, data, headers):
    request = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        detail = error.read().decode(errors="replace")[:250]
        raise RuntimeError(f"SMS provider said {error.code}: {detail}") from None


def send_sms(to, text):
    if not sms_configured():
        raise RuntimeError("SMS is not set up: see .env.example")
    provider = sms_provider()

    if provider == "fast2sms":     # Indian numbers only, paid per SMS
        reply = json.loads(_post(
            "https://www.fast2sms.com/dev/bulkV2",
            json.dumps({"route": "q", "message": text, "numbers": to[-10:]}).encode(),
            {"authorization": env("FAST2SMS_API_KEY"), "Content-Type": "application/json", "User-Agent": "PillSync"},
        ))
        if not reply.get("return"):
            raise RuntimeError(f"Fast2SMS: {reply.get('message')}")
    elif provider == "textbee":    # sends through your own Android phone and SIM
        _post(
            "https://api.textbee.dev/api/v1/gateway/send-sms",
            json.dumps({"recipients": [to], "message": text}).encode(),
            {"x-api-key": env("TEXTBEE_API_KEY"), "Content-Type": "application/json"},
        )
    elif provider == "twilio":     # needs a paid account for custom text
        sid = env("TWILIO_ACCOUNT_SID")
        token = base64.b64encode(f"{sid}:{env('TWILIO_AUTH_TOKEN')}".encode()).decode()
        _post(
            f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
            urllib.parse.urlencode({"To": to, "From": env("TWILIO_FROM"), "Body": text}).encode(),
            {"Authorization": f"Basic {token}"},
        )
    elif provider == "console":    # demo mode: prints instead of sending
        print(f"[SMS to {to}] {text}", flush=True)