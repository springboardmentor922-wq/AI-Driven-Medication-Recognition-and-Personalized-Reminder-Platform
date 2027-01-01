"""Optional generic notification delivery; never include medication names in external messages."""
import os, logging, smtplib
from email.message import EmailMessage
from .db import db
log=logging.getLogger(__name__)
def dispatch():
    # Intended for one scheduler process. In-app inbox is durable irrespective of provider.
    with db() as d:
        rows=d.all("""SELECT n.id,n.user_id,u.email,u.phone,COALESCE(p.push,1) AS push,
          COALESCE(p.email,0) AS mail,COALESCE(p.sms,0) AS sms
          FROM notifications n JOIN users u ON u.id=n.user_id LEFT JOIN preferences p ON p.user_id=u.id
          WHERE n.dispatched=0 AND u.active=1 ORDER BY n.id LIMIT 50""")
        for r in rows:
            message="You have a new PillSync notification. Open the app to review it."
            try:
                if r["push"] and os.getenv("GOOGLE_APPLICATION_CREDENTIALS"):
                    import firebase_admin
                    from firebase_admin import messaging
                    if not firebase_admin._apps: firebase_admin.initialize_app()
                    for dev in d.all("SELECT token FROM devices WHERE user_id=?",(r["user_id"],)):
                        try: messaging.send(messaging.Message(notification=messaging.Notification(title="PillSync",body=message),token=dev["token"]))
                        except messaging.UnregisteredError: d.execute("DELETE FROM devices WHERE token=?",(dev["token"],))
                if r["mail"] and os.getenv("SMTP_HOST"):
                    m=EmailMessage(); m["From"]=os.environ["SMTP_FROM"];m["To"]=r["email"];m["Subject"]="PillSync notification";m.set_content(message)
                    with smtplib.SMTP(os.environ["SMTP_HOST"],int(os.getenv("SMTP_PORT","587")),timeout=10) as c:
                        c.starttls()
                        if os.getenv("SMTP_USER"): c.login(os.environ["SMTP_USER"],os.environ["SMTP_PASSWORD"])
                        c.send_message(m)
                if r["sms"] and r["phone"] and os.getenv("TWILIO_ACCOUNT_SID"):
                    import httpx
                    sid=os.environ["TWILIO_ACCOUNT_SID"]
                    response=httpx.post(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",auth=(sid,os.environ["TWILIO_AUTH_TOKEN"]),data={"From":os.environ["TWILIO_FROM"],"To":r["phone"],"Body":message},timeout=10)
                    response.raise_for_status()
                d.execute("UPDATE notifications SET dispatched=1 WHERE id=?",(r["id"],))
            except Exception:
                log.warning("External notification delivery failed for event %s",r["id"])
