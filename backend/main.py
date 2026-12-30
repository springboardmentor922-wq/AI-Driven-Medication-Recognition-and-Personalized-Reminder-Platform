import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from backend.config import settings
from backend.database import Base, SessionLocal, engine
from backend.models import Role
from backend.routes import admin, auth, caregivers, medicines, notifications, patients
from backend.services.push_notifications import is_firebase_configured
from backend.services.reminders import run_reminder_scheduler

ROLE_NAMES = ("patient", "caregiver", "admin")
logger = logging.getLogger(__name__)


def initialize_database() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as database:
        present = {role.role_name for role in database.query(Role).all()}
        for role_name in ROLE_NAMES:
            if role_name not in present:
                database.add(Role(role_name=role_name))
        database.commit()


def create_app(init_db: bool | None = None) -> FastAPI:
    should_initialize = settings.auto_create_schema if init_db is None else init_db

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if should_initialize:
            initialize_database()
        scheduler_task = None
        if is_firebase_configured():
            scheduler_task = asyncio.create_task(run_reminder_scheduler())
        else:
            logger.info("Firebase push reminders are disabled; configure Firebase credentials to enable them.")
        try:
            yield
        finally:
            if scheduler_task:
                scheduler_task.cancel()
                try:
                    await scheduler_task
                except asyncio.CancelledError:
                    pass

    application = FastAPI(
        title="PillSync API",
        description="PillSync Milestone 1 patient, caregiver, account, and caregiver assignment management API.",
        version="1.0.0",
        lifespan=lifespan,
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    application.include_router(auth.router, prefix="/api/v1")
    application.include_router(patients.router, prefix="/api/v1")
    application.include_router(medicines.router, prefix="/api/v1")
    application.include_router(caregivers.router, prefix="/api/v1")
    application.include_router(admin.router, prefix="/api/v1")
    application.include_router(notifications.router, prefix="/api/v1")


    @application.get("/health", tags=["operations"])
    def health_check() -> dict[str, str]:
        return {"status": "ok"}

    @application.get("/health/ready", tags=["operations"])
    def readiness_check() -> dict[str, str]:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {"status": "ready", "database": "connected"}

    return application


app = create_app()