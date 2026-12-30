from fastapi import APIRouter

from app.api.routes import (
    auth,
    caregiver_assignments,
    caregiver_dashboard,
    caregiver_profiles,
    health_conditions,
    medications,
    medication_history,
    medicines,
    medicine_info,
    medicine_scans,
    medication_schedules,
    reminders,
    refill_predictions,
    refill_reminders,
    patient_profiles,
    fcm_devices,
    google_calendar,
    users,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(patient_profiles.router)
api_router.include_router(caregiver_profiles.router)
api_router.include_router(caregiver_assignments.router)
api_router.include_router(caregiver_dashboard.router)
api_router.include_router(health_conditions.router)
api_router.include_router(medications.router)
api_router.include_router(medicines.router)
api_router.include_router(medicine_info.router)
api_router.include_router(medicine_scans.router)
api_router.include_router(medication_schedules.router)
api_router.include_router(reminders.router)
api_router.include_router(refill_predictions.router)
api_router.include_router(refill_reminders.router)
api_router.include_router(medication_history.router)
api_router.include_router(fcm_devices.router)
api_router.include_router(google_calendar.router)
