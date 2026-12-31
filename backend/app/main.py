import os
from app.routes.caregiver import router as caregiver_router
from app.routes.patient import router as patient_router
from app.routes.assignment import router as assignment_router
from app.routes.health_condition import router as health_condition_router
from app.roles import require_roles
from app.models.medication import Medication
from app.models.medication_schedule import MedicationSchedule
from app.models.dose import Dose
from app.models.reminder import Reminder
from app.models.notification import Notification
from app.models.google_calendar_token import GoogleCalendarToken
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.routes.admin import router as admin_router
from app.database import test_db_connection, engine
from app.routes.auth import router as auth_router
from app.routes.medication import router as medication_router
from app.routes.dose import router as dose_router
from app.routes.reminder import router as reminder_router
from app.routes.notification import router as notification_router
from app.routes.device_token import router as device_token_router
from app.routes.email import router as email_router
from app.routes.ocr import router as ocr_router
from app.routes.refill import router as refill_router
from app.routes.google_calendar import router as google_calendar_router
from app.reminder_scheduler import (
    start_reminder_scheduler,
    stop_reminder_scheduler
)
GoogleCalendarToken.__table__.create(bind=engine, checkfirst=True)
app = FastAPI(
    title="PillSync API",
    description="Intelligent Medicine Reminder and Medication Tracking Platform",
    version="1.0.0"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        *[origin.strip() for origin in os.getenv("CORS_ORIGINS", "").split(",") if origin.strip()]
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
@app.on_event("startup")
def start_scheduler():
    start_reminder_scheduler()


@app.on_event("shutdown")
def stop_scheduler():
    stop_reminder_scheduler()

@app.get("/")
def home():
    return {
        "message": "Welcome to PillSync API",
        "status": "Running"
    }


@app.get("/health/db")
def database_health():
    try:
        test_db_connection()

        return {
            "database": "PostgreSQL",
            "status": "Connected",
            "message": "PillSync database connection successful"
        }

    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed. Check backend configuration."
        ) from error


# Register authentication routes
app.include_router(auth_router)
app.include_router(patient_router)
app.include_router(caregiver_router)
app.include_router(assignment_router)
app.include_router(admin_router)
app.include_router(medication_router)
app.include_router(dose_router)
app.include_router(reminder_router)
app.include_router(notification_router)
app.include_router(device_token_router)
app.include_router(email_router)
app.include_router(ocr_router)
app.include_router(refill_router)
app.include_router(google_calendar_router)
app.include_router(health_condition_router)
from fastapi import Depends
from app.dependencies import get_current_user
from app.models.user import User


@app.get("/auth/me")
def read_current_user(current_user: User = Depends(get_current_user)):
    return {
        "user_id": current_user.user_id,
        "full_name": current_user.full_name,
        "email": current_user.email
    }



@app.get("/admin/dashboard")
def admin_dashboard(
    role: str = Depends(require_roles("Admin"))
):
    return {
        "message": "Welcome to the Admin Dashboard!",
        "role": role
    }


