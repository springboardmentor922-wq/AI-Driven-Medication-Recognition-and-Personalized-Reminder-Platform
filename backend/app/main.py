from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.database import engine
from app.core.config import settings
from app.api.auth import router as auth_router
from app.api.profiles import router as profiles_router
from app.api.medications import router as medications_router
from app.api.medication_schedules import router as schedules_router
from app.api.reminders import router as reminders_router
from app.api.history import router as history_router
from app.api.analytics import router as analytics_router
from app.api.appointments import router as appointments_router
from app.api.medication_recognition import router as medication_recognition_router
from app.api.devices import router as devices_router
from app.api.notification_settings import router as notification_settings_router
from app.api.caregiver import router as caregiver_router
from app.api.ai_assistant import router as ai_assistant_router
from app.api.care_chat import router as care_chat_router
from app.api.medication_refills import router as medication_refills_router
from app.api.admin import router as admin_router
from app.api.admin_monitoring import router as admin_monitoring_router
from app.api.internal_worker import router as internal_worker_router
from app.api.support import router as support_router


app = FastAPI(
    title="PillSync API",
    description="AI-Driven Medication Recognition and Personalized Reminder Platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip().rstrip("/") for origin in settings.CORS_ORIGINS.split(",") if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(profiles_router)
app.include_router(medications_router)
app.include_router(schedules_router)
app.include_router(reminders_router)
app.include_router(history_router)
app.include_router(analytics_router)
app.include_router(appointments_router)
app.include_router(medication_recognition_router)
app.include_router(devices_router)
app.include_router(notification_settings_router)
app.include_router(caregiver_router)
app.include_router(ai_assistant_router)
app.include_router(care_chat_router)
app.include_router(medication_refills_router)
app.include_router(admin_router)
app.include_router(admin_monitoring_router)
app.include_router(internal_worker_router)
app.include_router(support_router)


@app.get("/")
def root():
    return {
        "message": "Welcome to PillSync API",
        "status": "running",
        "version": "1.0.0",
    }


@app.get("/api/health")
def health_check():
    try:
        with engine.connect() as connection:
            database = connection.execute(
                text("SELECT current_database()")
            ).scalar_one()

        return {
            "status": "healthy",
            "service": "PillSync Backend",
            "database": "connected",
            "database_name": database,
        }

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail={
                "status": "unhealthy",
                "database": "disconnected",
            },
        )
