from dotenv import load_dotenv

load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from apscheduler.schedulers.background import BackgroundScheduler
from .database import engine, Base, SessionLocal
from . import models, auth, profile, admin, medication, caregiver, ocr, refill, refill_alerts, analytics
from .security import hash_password

Base.metadata.create_all(bind=engine)


def seed_roles():
    db = SessionLocal()
    try:
        for name in ("patient", "caregiver", "admin"):
            if not db.query(models.Role).filter(models.Role.name == name).first():
                db.add(models.Role(name=name))
        db.commit()
    finally:
        db.close()


def seed_admin():
    db = SessionLocal()
    try:
        email = "admin@pillsync.com"
        if not db.query(models.User).filter(models.User.email == email).first():
            role = db.query(models.Role).filter(models.Role.name == "admin").first()
            db.add(models.User(
                full_name="PillSync Admin",
                email=email,
                hashed_password=hash_password("Admin@123"),
                role_id=role.id,
            ))
            db.commit()
    finally:
        db.close()


seed_roles()
seed_admin()

scheduler = BackgroundScheduler()
scheduler.add_job(medication.check_scheduled_reminders, "interval", seconds=30)
scheduler.add_job(refill_alerts.scheduled_refill_job, "cron", hour=9, minute=0)
scheduler.start()

app = FastAPI(title="PillSync API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(admin.router)
app.include_router(medication.router)
app.include_router(caregiver.router)
app.include_router(ocr.router)
app.include_router(refill.router)
app.include_router(refill_alerts.router)
app.include_router(analytics.router)


@app.get("/")
def home():
    return {"message": "PillSync backend is running (Milestones 1, 2 & 3)"}