
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend import models
from backend.database import Base, engine

from backend.routers.auth import router as auth_router
from backend.routers.profiles import router as profiles_router
from backend.routers.medications import router as medications_router
from backend.routers.health_conditions import router as health_conditions_router
from backend.routers.admin import router as admin_router
from backend.routers.notifications import router as notifications_router
from backend.routers.ocr import router as ocr_router
from backend.services.scheduler_service import (
    start_scheduler,
    stop_scheduler
)


# Create database tables if they do not already exist
Base.metadata.create_all(bind=engine)


@asynccontextmanager
async def lifespan(app: FastAPI):

    # Initialize Firebase Admin SDK
    from backend import firebase_admin as firebase_config

    print(
        "[PillSync Firebase] "
        "Admin SDK initialized successfully."
    )

    # Start background medication scheduler
    start_scheduler()

    print("[PillSync] Background scheduler started.")

    yield

    # Stop background scheduler during shutdown
    stop_scheduler()

    print("[PillSync] Background scheduler stopped.")


# Initialize FastAPI application
app = FastAPI(
    title="PillSync API",
    description=(
        "AI-Driven Medication Recognition "
        "and Personalized Reminder Platform"
    ),
    version="1.0.0",
    lifespan=lifespan
)


# Allow communication with React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Register application routes
app.include_router(auth_router)
app.include_router(profiles_router)
app.include_router(medications_router)
app.include_router(health_conditions_router)
app.include_router(admin_router)
app.include_router(notifications_router)
app.include_router(ocr_router)

# Root endpoint
@app.get("/")
def home():
    return {
        "message": "Welcome to PillSync API",
        "status": "Backend is running successfully"
    }


# Health check endpoint
@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }
