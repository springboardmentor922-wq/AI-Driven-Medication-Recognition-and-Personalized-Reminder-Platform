import secrets

from fastapi import APIRouter, Header, HTTPException, status
from sqlalchemy import text

from app.core.config import settings
from app.core.database import engine
from app.services.reminder_worker import generate_reminders


router = APIRouter(
    prefix="/api/internal",
    tags=["Internal Worker"],
)

# A fixed PostgreSQL advisory-lock key dedicated to this worker.
WORKER_LOCK_KEY = 728194620251


@router.post("/reminder-worker/run")
def run_reminder_worker(
    worker_secret: str | None = Header(
        default=None,
        alias="X-Worker-Secret",
    ),
):
    configured_secret = settings.REMINDER_WORKER_SECRET

    if not configured_secret:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Reminder worker trigger is not configured.",
        )

    if (
        not worker_secret
        or not secrets.compare_digest(
            worker_secret,
            configured_secret,
        )
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid worker authorization.",
        )

    # Keep this transaction and its connection open for the entire
    # worker execution. Transaction-level advisory locks are compatible
    # with transaction-pooled PostgreSQL connections.
    with engine.begin() as lock_connection:
        acquired = lock_connection.execute(
            text("SELECT pg_try_advisory_xact_lock(:lock_key)"),
            {"lock_key": WORKER_LOCK_KEY},
        ).scalar_one()

        if not acquired:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A reminder worker execution is already running.",
            )

        result = generate_reminders(
            horizon_hours=48,
            dry_run=False,
        )

        return {
            "status": "completed",
            "worker": result,
        }
