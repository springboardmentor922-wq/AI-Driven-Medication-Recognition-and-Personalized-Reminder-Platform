from app.schemas.auth import UserRegister, UserLogin, UserResponse, Token
from app.schemas.profile import (
    PatientProfileCreate,
    PatientProfileResponse,
    CaregiverProfileCreate,
    CaregiverProfileResponse,
)
from app.schemas.medication_schedule import (
    MedicationScheduleCreate,
    MedicationScheduleUpdate,
    MedicationScheduleResponse,
)

from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentUpdate,
    AppointmentResponse,
)
__all__ = [
    "UserRegister",
    "UserLogin",
    "UserResponse",
    "Token",
    "PatientProfileCreate",
    "PatientProfileResponse",
    "CaregiverProfileCreate",
    "CaregiverProfileResponse",
    "MedicationScheduleCreate",
    "MedicationScheduleUpdate",
    "MedicationScheduleResponse",
    "AppointmentResponse",
    "AppointmentUpdate",
    "AppointmentCreate",
]
