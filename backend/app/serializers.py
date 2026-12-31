from .models import CaregiverProfile, PatientProfile
from .schemas import CaregiverProfileOut, PatientProfileOut


def patient_out(p: PatientProfile) -> PatientProfileOut:
    return PatientProfileOut(
        id=p.id,
        user_id=p.user_id,
        full_name=p.user.full_name,
        email=p.user.email,
        date_of_birth=p.date_of_birth,
        contact_number=p.contact_number,
        conditions=[c.name for c in p.conditions],
    )


def caregiver_out(c: CaregiverProfile) -> CaregiverProfileOut:
    return CaregiverProfileOut(
        id=c.id,
        user_id=c.user_id,
        full_name=c.user.full_name,
        email=c.user.email,
        contact_number=c.contact_number,
        patients=[patient_out(a.patient) for a in c.assignments],
    )
