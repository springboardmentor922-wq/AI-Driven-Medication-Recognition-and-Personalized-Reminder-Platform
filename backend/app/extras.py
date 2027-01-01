"""Spec additions: Google OAuth2 login, sessions, emergency alerts, reports."""
import hashlib, os, secrets
from datetime import timedelta
from zoneinfo import ZoneInfo
import jwt
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from .db import db
from .engine import now, iso, dt, alert, caregivers
from .security import current_user, token, oauth, require, patient_access, verify, hash_password

router = APIRouter(prefix="/api")
google_keys = jwt.PyJWKClient("https://www.googleapis.com/oauth2/v3/certs")

class Google(BaseModel): credential: str
class Password(BaseModel):
    old: str = Field(max_length=128)
    new: str = Field(min_length=8, max_length=128)

@router.post("/auth/google")
def google_login(p: Google):
    client = os.getenv("GOOGLE_CLIENT_ID")
    if not client: raise HTTPException(503, "Google login is not configured")
    try:
        key = google_keys.get_signing_key_from_jwt(p.credential).key
        c = jwt.decode(p.credential, key, algorithms=["RS256"], audience=client,
                       issuer=["accounts.google.com", "https://accounts.google.com"])
    except jwt.PyJWTError: raise HTTPException(401, "Invalid Google credential")
    if not c.get("email_verified"): raise HTTPException(401, "Email not verified")
    email = c["email"].lower()
    with db() as d:
        d.execute("INSERT INTO users(name,email,password,role,created_at) VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING",
                  (c.get("name") or email, email, "google$" + secrets.token_hex(16), "patient", iso(now())))
        u = d.one("SELECT * FROM users WHERE email=? AND active=1", (email,))
    # Never auto-link to a password account: its email was not verified at signup.
    if not u or not u["password"].startswith("google$"): raise HTTPException(409, "Sign in with your password")
    return {"access_token": token(u["id"]), "token_type": "bearer"}

@router.post("/auth/logout")
def logout(value=Depends(oauth), u=Depends(current_user)):
    with db() as d:
        d.execute("INSERT INTO revoked(digest) VALUES(?) ON CONFLICT DO NOTHING", (hashlib.sha256(value.encode()).hexdigest(),))
    return {"ok": True}

@router.put("/auth/password")
def change_password(p: Password, u=Depends(current_user)):
    if u["password"].startswith("google$") or not verify(p.old, u["password"]): raise HTTPException(400, "Current password is incorrect")
    with db() as d: d.execute("UPDATE users SET password=? WHERE id=?", (hash_password(p.new), u["id"]))
    return {"ok": True}

@router.post("/emergency")
def emergency(u=Depends(current_user)):
    require(u, "patient")
    t = now()
    with db() as d:
        count = len(caregivers(d, u["id"]))
        if not count: raise HTTPException(400, "No caregiver is assigned")
        alert(d, u["id"], "emergency", f"{u['name']} requested urgent help.", f"sos:{u['id']}:{t:%Y%m%d%H%M}", t)
    return {"caregivers_queued": count}

@router.get("/reports")
def report(period: str = Query("weekly", pattern="^(weekly|monthly)$"), patient_id: int | None = None, u=Depends(current_user)):
    t = now()
    with db() as d:
        pid = patient_access(d, u, patient_id)
        zone = ZoneInfo(d.one("SELECT timezone FROM users WHERE id=?", (pid,))["timezone"])
        rows = d.all("""SELECT o.status,o.due_at,m.condition FROM doses o JOIN medicines m ON m.id=o.medicine_id
            WHERE o.patient_id=? AND o.due_at>=? AND o.due_at<=? AND o.status IN ('taken','missed') ORDER BY o.due_at""",
            (pid, iso(t - timedelta(days=7 if period == "weekly" else 30)), iso(t)))
    pct = lambda items: round(100 * sum(items) / len(items), 1) if items else None
    days, groups = {}, {}
    for r in rows:
        ok = r["status"] == "taken"
        days.setdefault(dt(r["due_at"]).astimezone(zone).date(), []).append(ok)
        groups.setdefault(r["condition"] or "Other", []).append(ok)
    streak = 0  # consecutive scheduled days, newest first, with every recorded dose taken
    for day in sorted(days, reverse=True):
        if not all(days[day]): break
        streak += 1
    return {"period": period, "adherence": pct([r["status"] == "taken" for r in rows]),
            "missed": sum(r["status"] == "missed" for r in rows), "streak_days": streak,
            "by_condition": {k: pct(v) for k, v in groups.items()}}
