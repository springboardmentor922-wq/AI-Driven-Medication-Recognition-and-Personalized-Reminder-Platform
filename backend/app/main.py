
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine
from . import models, scheduler

from .auth import router as auth_router
from .profiles import router as profiles_router
from .caregiver import router as caregiver_router
from .medicines import router as medicines_router
from .schedules import router as schedules_router
from .notifications import router as notifications_router
from .ocr import router as ocr_router
from .analytics import router as analytics_router
from .calendar import router as calendar_router
from .calendar_reminders import router as calendar_reminders_router
from .refill_prediction import router as refill_router
from .doses import router as doses_router
from .admin import router as admin_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    print("PillSync database connected.")

    scheduler.start_scheduler()
    print("PillSync application started.")

    yield

    scheduler.stop_scheduler()
    print("PillSync application stopped.")


app = FastAPI(
    title="PillSync API",
    description=(
        "AI-Driven Medication Recognition and "
        "Personalized Reminder Platform"
    ),
    version="1.0.0",
    lifespan=lifespan
)


# CORS configuration
frontend_urls = os.getenv("FRONTEND_URL", "")

allowed_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://pillsync-frontend-sooty.vercel.app",
]

# Add additional frontend URLs from Render environment variables
if frontend_urls:
    allowed_origins.extend(
        url.strip().rstrip("/")
        for url in frontend_urls.split(",")
        if url.strip()
    )

# Remove duplicate origins
allowed_origins = list(dict.fromkeys(allowed_origins))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register API routers
app.include_router(auth_router)
app.include_router(profiles_router)
app.include_router(caregiver_router)
app.include_router(medicines_router)
app.include_router(schedules_router)
app.include_router(notifications_router)
app.include_router(ocr_router)
app.include_router(analytics_router)
app.include_router(calendar_router)
app.include_router(calendar_reminders_router)
app.include_router(refill_router)
app.include_router(doses_router)
app.include_router(admin_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to PillSync API",
        "status": "running",
        "version": "1.0.0"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "PillSync"
    }
