from fastapi import APIRouter
from backend.app.api.v1.endpoints import health, auth, profiles, admin, medicines, notifications, ocr, analytics, safety, care_plans

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(profiles.router, prefix="/profiles", tags=["Profiles & Health"])
api_router.include_router(medicines.router, prefix="/medicines", tags=["Medicines & Schedules"])
api_router.include_router(notifications.router, prefix="/notifications", tags=["Push Notifications"])
api_router.include_router(ocr.router, prefix="/ocr", tags=["AI Prescription OCR"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["Refill Forecast & Analytics"])
api_router.include_router(safety.router, prefix="/safety", tags=["Clinical Safety, SOS & PDF Reports"])
api_router.include_router(care_plans.router, prefix="/care-plans", tags=["AI Post-Consultation Care Plans"])
api_router.include_router(admin.router, prefix="/admin", tags=["Admin Operations"])
