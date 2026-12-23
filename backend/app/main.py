from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import CORS_ORIGINS, DEBUG, ENVIRONMENT
from app.database.connection import engine, get_db
from app.routes.auth import router as auth_router
from app.routes.profiles import router as profiles_router
from app.routes.medications import router as medication_router
from app.routes.admin import router as admin_router

_PLACEHOLDER_SECRETS = {
    "replace-with-a-long-random-secret",
    "change-me",
    "changeme",
    "secret",
}


def validate_runtime_configuration() -> None:
    """Fail fast at startup if required production security settings are missing or unsafe."""
    secret = security.JWT_SECRET_KEY.strip()
    if not secret:
        raise RuntimeError("JWT_SECRET_KEY must be configured before starting the API")
    if secret.lower() in _PLACEHOLDER_SECRETS:
        raise RuntimeError("JWT_SECRET_KEY cannot use a placeholder value")
    if not DEBUG and len(secret) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must be at least 32 characters when DEBUG is disabled"
        )
    if ENVIRONMENT == "production" and "*" in CORS_ORIGINS:
        raise RuntimeError(
            "CORS_ORIGINS cannot include wildcard '*' when credentials are enabled"
        )


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    validate_runtime_configuration()
    try:
        yield
    finally:
        engine.dispose()


app = FastAPI(
    title="PillSync API",
    description="Intelligent Medicine Reminder and Medication Tracking Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next) -> Response:
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    return response


app.include_router(auth_router)
app.include_router(profiles_router)
app.include_router(medication_router)
app.include_router(admin_router)


@app.get("/")
def home() -> dict[str, str]:
    return {
        "message": "Welcome to PillSync API",
        "status": "Backend is running successfully",
    }


@app.get("/health")
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable",
        ) from error
    return {
        "status": "healthy",
        "database": "connected",
    }