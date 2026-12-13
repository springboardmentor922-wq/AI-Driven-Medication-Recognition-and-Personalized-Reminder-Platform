from fastapi.middleware.cors import CORSMiddleware
from app.routers.admin import router as admin_router
from fastapi import FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.database import engine
from app.routers.auth import router as auth_router
from app.routers.patient import router as patient_router
from app.routers.caregiver import router as caregiver_router

app = FastAPI(
    title=settings.APP_NAME,
    description="Intelligent Medicine Reminder and Medication Tracking Platform",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(auth_router)
app.include_router(patient_router)
app.include_router(caregiver_router)
app.include_router(admin_router)

@app.get("/")
def home():
    return {
        "message": "Welcome to PillSync API",
        "status": "running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }


@app.get("/database-check")
def database_check():
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))

        return {
            "status": "success",
            "message": "PostgreSQL connected successfully"
        }

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Database connection failed"
        )