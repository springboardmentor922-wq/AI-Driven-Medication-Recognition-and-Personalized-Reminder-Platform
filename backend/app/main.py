import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi import Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.api.router import api_router
from app.core.config import settings
from app.db.base import Base
from app.db.session import engine, get_db
from app.models import (
    CaregiverAssignment,
    MedicationDoseReminder,
    MedicationHistory,
    Medicine,
    MedicineScan,
    RefillReminder,
    UserDeviceToken,
)
from app.services.reminder_scheduler import run_reminder_scheduler
from app.services.push_notifications import initialize_firebase_messaging

logger = logging.getLogger(__name__)


def _prepare_database() -> None:
    Base.metadata.create_all(bind=engine)
    for model in (CaregiverAssignment, MedicationHistory, MedicineScan):
        for index in model.__table__.indexes:
            index.create(bind=engine, checkfirst=True)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    if Medicine.__tablename__ not in Base.metadata.tables:
        raise RuntimeError("The Medicine model is not registered with Base.metadata.")
    if MedicationDoseReminder.__tablename__ not in Base.metadata.tables:
        raise RuntimeError(
            "The MedicationDoseReminder model is not registered with Base.metadata."
        )
    if RefillReminder.__tablename__ not in Base.metadata.tables:
        raise RuntimeError("The RefillReminder model is not registered with Base.metadata.")
    if UserDeviceToken.__tablename__ not in Base.metadata.tables:
        raise RuntimeError(
            "The UserDeviceToken model is not registered with Base.metadata."
        )
    if MedicationHistory.__tablename__ not in Base.metadata.tables:
        raise RuntimeError(
            "The MedicationHistory model is not registered with Base.metadata."
        )
    if MedicineScan.__tablename__ not in Base.metadata.tables:
        raise RuntimeError(
            "The MedicineScan model is not registered with Base.metadata."
        )
    if settings.environment != "production":
        await run_in_threadpool(_prepare_database)
    initialize_firebase_messaging()
    stop_scheduler = asyncio.Event()
    scheduler_task = asyncio.create_task(run_reminder_scheduler(stop_scheduler))
    try:
        yield
    finally:
        stop_scheduler.set()
        await scheduler_task


app = FastAPI(
    title="PillSync API",
    description="API for medication recognition and personalized reminders.",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(api_router)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/live", tags=["health"])
def liveness_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/health/ready", tags=["health"])
@app.get("/health/db", tags=["health"])
def database_health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        logger.exception("Database readiness check failed.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database connection is unavailable.",
        ) from None
    return {"status": "ok", "database": "connected"}
