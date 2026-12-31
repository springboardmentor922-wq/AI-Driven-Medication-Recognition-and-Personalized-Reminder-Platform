import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import CORS_ORIGINS, ENABLE_SCHEDULER, REMINDER_POLL_SECONDS
from .database import Base, SessionLocal, engine
from .routers import analytics as analytics_router, admin, auth, doses, medicines, notifications, ocr, profiles, schedules
from .seed import seed
from .services.reminders import process_reminders

log = logging.getLogger("pillsync")

from .services.refill import run_periodic  # noqa: E402


def _reminder_pass() -> None:
    with SessionLocal() as db:
        process_reminders(db)
        run_periodic(db)  # refill + prescription-expiry alerts, throttled to every 10 minutes


async def reminder_loop() -> None:
    """Background task: checks schedules every few seconds, even when nobody has the site open."""
    while True:
        try:
            await asyncio.to_thread(_reminder_pass)
        except Exception:
            log.exception("Reminder pass failed")
        await asyncio.sleep(REMINDER_POLL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed(db)
    task = asyncio.create_task(reminder_loop()) if ENABLE_SCHEDULER else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="PillSync API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth.router)
app.include_router(profiles.router)
app.include_router(admin.router)
app.include_router(medicines.router)
app.include_router(schedules.router)
app.include_router(doses.router)
app.include_router(notifications.router)
app.include_router(ocr.router)
app.include_router(analytics_router.router)
app.include_router(analytics_router.admin)


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok"}
