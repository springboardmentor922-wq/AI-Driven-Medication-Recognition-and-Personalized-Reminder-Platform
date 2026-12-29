import asyncio
from contextlib import asynccontextmanager, suppress
import json
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import get_settings
from app.core.database import Base, SessionLocal, engine
from app.core.middleware import GatewayMiddleware
from app.models import User
from app.routers import (
    adherence,
    admin,
    analytics,
    auth,
    calendar,
    medicines,
    notifications,
    ocr,
    refill,
    reminders,
    users,
)
from app.seed import seed_demo_data
from app.services.access_service import get_accessible_profile_ids
from app.services.notification_service import dispatch_due_reminder_notifications
from app.services.reminder_service import generate_daily_reminders

settings = get_settings()
logger = logging.getLogger("pillsync.startup")


async def _reminder_scheduler_loop():
    """Periodically generate today's reminders and dispatch due medicine emails/alerts."""
    while True:
        await asyncio.sleep(60)
        db = SessionLocal()
        try:
            active_users = db.query(User).filter(User.is_active.is_(True)).all()
            for u in active_users:
                profile_ids = get_accessible_profile_ids(db, u)
                if profile_ids:
                    generate_daily_reminders(db, profile_ids)
                    dispatch_due_reminder_notifications(db, u, profile_ids, include_all_today=False)
        except Exception as exc:
            db.rollback()
            logger.warning("Reminder scheduler iteration failed: %s", exc)
        finally:
            db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.SEED_DEMO_DATA:
        logger.info("SEED_DEMO_DATA is enabled; running idempotent demo seed check.")
        db = SessionLocal()
        try:
            summary = seed_demo_data(db)
            logger.info("Demo seed check completed: %s", json.dumps(summary))
        except Exception:
            db.rollback()
            logger.exception(
                "Demo data seeding failed during startup; continuing without modifying existing data."
            )
        finally:
            db.close()
    else:
        logger.info("SEED_DEMO_DATA is disabled; skipping demo data seeding.")
    scheduler_task = asyncio.create_task(_reminder_scheduler_loop())
    try:
        yield
    finally:
        scheduler_task.cancel()
        with suppress(asyncio.CancelledError):
            await scheduler_task


app = FastAPI(
    title="PillSync API Gateway",
    description=(
        "Intelligent Medicine Reminder, OCR Prescription Extraction, "
        "Medication Adherence Tracking & AI Refill Prediction Platform"
    ),
    version=settings.VERSION,
    lifespan=lifespan,
)

app.add_middleware(GatewayMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

api_prefix = settings.API_V1_PREFIX
app.include_router(auth.router, prefix=api_prefix)
app.include_router(users.router, prefix=api_prefix)
app.include_router(medicines.router, prefix=api_prefix)
app.include_router(ocr.router, prefix=api_prefix)
app.include_router(reminders.router, prefix=api_prefix)
app.include_router(calendar.router, prefix=api_prefix)
app.include_router(adherence.router, prefix=api_prefix)
app.include_router(refill.router, prefix=api_prefix)
app.include_router(notifications.router, prefix=api_prefix)
app.include_router(analytics.router, prefix=api_prefix)
app.include_router(admin.router, prefix=api_prefix)


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "PillSync API Gateway", "version": settings.VERSION}

