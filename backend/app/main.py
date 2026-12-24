import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from backend.app.core.config import settings
from backend.app.core.database import SessionLocal
from backend.app.core.init_db import init_db
from backend.app.api.v1.router import api_router
from backend.app.services.notification_dispatcher import run_scheduled_checks


def _run_scheduler_iteration() -> None:
    db = SessionLocal()
    try:
        run_scheduled_checks(db)
    finally:
        db.close()


async def _background_scheduler_loop() -> None:
    interval = max(15, settings.SCHEDULER_INTERVAL_SECONDS)
    while True:
        try:
            await asyncio.sleep(interval)
            await asyncio.to_thread(_run_scheduler_iteration)
        except asyncio.CancelledError:
            break
        except Exception as exc:
            print(f"Background scheduler notice: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize tables and seed initial roles
    init_db()
    scheduler_task = None
    if settings.SCHEDULER_ENABLED:
        scheduler_task = asyncio.create_task(_background_scheduler_loop())
    try:
        yield
    finally:
        if scheduler_task:
            scheduler_task.cancel()
            try:
                await scheduler_task
            except asyncio.CancelledError:
                pass


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="PillSync: Intelligent Medicine Reminder and Medication Tracking Platform API",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register API v1 routes
app.include_router(api_router, prefix=settings.API_V1_STR)


@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to PillSync API",
        "docs": "/docs",
        "health": f"{settings.API_V1_STR}/health",
    }
