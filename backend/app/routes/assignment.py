
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.caregiver_profile import CaregiverProfile
from app.models.patient_profile import PatientProfile
from app.models.caregiver_assignment import CaregiverAssignment

router = APIRouter(
    prefix="/caregiver",
    tags=["Caregiver Assignments"]
)

@router.get("/assigned-patients")
def get_assigned_patients(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Caregiver")),
    db: Session = Depends(get_db)
):
    # Find the caregiver profile for the logged-in user
    caregiver = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.user_id
    ).first()

    if not caregiver:
        raise HTTPException(
            status_code=404,
            detail="Caregiver profile not found."
        )

    # Find only active assignments belonging to this caregiver
    assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver.caregiver_id,
        CaregiverAssignment.status == "Active"
    ).all()

    # Retrieve the patient details for those assignments
    results = []

    for assignment in assignments:
        patient = db.query(PatientProfile).filter(
            PatientProfile.patient_id == assignment.patient_id
        ).first()

        if patient:
            patient_user = db.query(User).filter(
                User.user_id == patient.user_id
            ).first()

            if patient_user:
                results.append({
                    "patient_id": patient.patient_id,
                    "full_name": patient_user.full_name,
                    "email": patient_user.email,
                    "date_of_birth": patient.date_of_birth,
                    "contact_number": patient.contact_number
                })

    return {
        "caregiver_id": caregiver.caregiver_id,
        "assigned_patients": results
    }
