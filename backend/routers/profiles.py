from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, aliased

from backend.database import get_db
from backend.models import (
    User,
    PatientProfile,
    CaregiverProfile,
    PatientCaregiverAssignment,
    UserRole
)

from backend.schemas import (
    PatientProfileCreate,
    CaregiverProfileCreate,
    AssignedPatientResponse,
    PatientCaregiverAssignmentCreate,
    UserStatusUpdate
)
from backend.routers.dependencies import get_current_user, require_role


router = APIRouter(
    prefix="/profiles",
    tags=["Profiles"]
)

@router.post(
    "/caregiver",
    status_code=status.HTTP_201_CREATED
)
def create_caregiver_profile(
    profile_data: CaregiverProfileCreate,
    current_user: User = Depends(
        require_role(UserRole.CAREGIVER)
    ),
    db: Session = Depends(get_db)
):
    existing_profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.id
    ).first()

    if existing_profile:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Caregiver profile already exists."
        )

    new_profile = CaregiverProfile(
        user_id=current_user.id,
        phone=profile_data.phone,
        address=profile_data.address,
        relationship=profile_data.relationship
    )

    db.add(new_profile)
    db.commit()
    db.refresh(new_profile)

    return {
        "message": "Caregiver profile created successfully.",
        "profile": {
            "id": new_profile.id,
            "phone": new_profile.phone,
            "address": new_profile.address,
            "relationship": new_profile.relationship
        }
    }

@router.get("/caregiver")
def get_caregiver_profile(
    current_user: User = Depends(
        require_role(UserRole.CAREGIVER)
    ),
    db: Session = Depends(get_db)
):
    profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile not found."
        )

    return {
        "message": "Caregiver profile retrieved successfully.",
        "profile": {
            "id": profile.id,
            "phone": profile.phone,
            "address": profile.address,
            "relationship": profile.relationship
        }
    }

@router.put("/caregiver")
def update_caregiver_profile(
    profile_data: CaregiverProfileCreate,
    current_user: User = Depends(
        require_role(UserRole.CAREGIVER)
    ),
    db: Session = Depends(get_db)
):
    profile = db.query(CaregiverProfile).filter(
        CaregiverProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Caregiver profile not found."
        )

    profile.phone = profile_data.phone
    profile.address = profile_data.address
    profile.relationship = profile_data.relationship

    db.commit()
    db.refresh(profile)

    return {
        "message": "Caregiver profile updated successfully.",
        "profile": {
            "id": profile.id,
            "phone": profile.phone,
            "address": profile.address,
            "relationship": profile.relationship
        }
    }

@router.post(
    "/patient",
    status_code=status.HTTP_201_CREATED
)
def create_patient_profile(
    profile_data: PatientProfileCreate,
    current_user: User = Depends(
        require_role(UserRole.PATIENT)
    ),
    db: Session = Depends(get_db)
):
    existing_profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.id
    ).first()

    if existing_profile:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Patient profile already exists."
        )

    new_profile = PatientProfile(
        user_id=current_user.id,
        phone=profile_data.phone,
        date_of_birth=profile_data.date_of_birth,
        gender=profile_data.gender,
        address=profile_data.address,
        emergency_contact=profile_data.emergency_contact
    )

    db.add(new_profile)
    db.commit()
    db.refresh(new_profile)

    return {
        "message": "Patient profile created successfully.",
        "profile": {
            "id": new_profile.id,
            "phone": new_profile.phone,
            "date_of_birth": new_profile.date_of_birth,
            "gender": new_profile.gender,
            "address": new_profile.address,
            "emergency_contact": new_profile.emergency_contact
        }
    }

@router.get("/patient")
def get_patient_profile(
    current_user: User = Depends(
        require_role(UserRole.PATIENT)
    ),
    db: Session = Depends(get_db)
):
    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found."
        )

    return {
        "message": "Patient profile retrieved successfully.",
        "profile": {
            "id": profile.id,
            "phone": profile.phone,
            "date_of_birth": profile.date_of_birth,
            "gender": profile.gender,
            "address": profile.address,
            "emergency_contact": profile.emergency_contact
        }
    }

@router.put("/patient")
def update_patient_profile(
    profile_data: PatientProfileCreate,
    current_user: User = Depends(
        require_role(UserRole.PATIENT)
    ),
    db: Session = Depends(get_db)
):
    profile = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.id
    ).first()

    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient profile not found."
        )

    profile.phone = profile_data.phone
    profile.date_of_birth = profile_data.date_of_birth
    profile.gender = profile_data.gender
    profile.address = profile_data.address
    profile.emergency_contact = profile_data.emergency_contact

    db.commit()
    db.refresh(profile)

    return {
        "message": "Patient profile updated successfully.",
        "profile": {
            "id": profile.id,
            "phone": profile.phone,
            "date_of_birth": profile.date_of_birth,
            "gender": profile.gender,
            "address": profile.address,
            "emergency_contact": profile.emergency_contact
        }
    }

@router.get("/caregiver/assigned-patients")
def get_assigned_patients(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.CAREGIVER))
):
    assigned_patients = (
        db.query(User, PatientProfile)
        .join(
            PatientCaregiverAssignment,
            PatientCaregiverAssignment.patient_id == User.id
        )
        .outerjoin(
            PatientProfile,
            PatientProfile.user_id == User.id
        )
        .filter(
            PatientCaregiverAssignment.caregiver_id == current_user.id,
            PatientCaregiverAssignment.is_active.is_(True),
            User.role == UserRole.PATIENT,
            User.is_active.is_(True)
        )
        .all()
    )

    patients = [
        {
            "id": patient.id,
            "full_name": patient.full_name,
            "email": patient.email,
            "phone": profile.phone if profile else None,
            "address": profile.address if profile else None
        }
        for patient, profile in assigned_patients
    ]

    return {
        "message": "Assigned patients retrieved successfully.",
        "patients": patients
    }

@router.get("/patient/assigned-caregivers")
def get_patient_assigned_caregivers(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.PATIENT))
):
    results = (
        db.query(
            User,
            CaregiverProfile,
            PatientCaregiverAssignment
        )
        .join(
            PatientCaregiverAssignment,
            PatientCaregiverAssignment.caregiver_id == User.id
        )
        .outerjoin(
            CaregiverProfile,
            CaregiverProfile.user_id == User.id
        )
        .filter(
            PatientCaregiverAssignment.patient_id == current_user.id,
            PatientCaregiverAssignment.is_active.is_(True),
            User.role == UserRole.CAREGIVER,
            User.is_active.is_(True)
        )
        .all()
    )

    caregivers = []

    for caregiver, profile, assignment in results:
        caregivers.append({
            "id": caregiver.id,
            "full_name": caregiver.full_name,
            "email": caregiver.email,
            "phone": profile.phone if profile else None,
            "is_active": assignment.is_active
        })

    return {"caregivers": caregivers}

@router.post(
    "/assign-patient",
    status_code=status.HTTP_201_CREATED
)
def assign_patient_to_caregiver(
    assignment_data: PatientCaregiverAssignmentCreate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db)
):
    patient = db.query(User).filter(
        User.id == assignment_data.patient_id,
        User.role == UserRole.PATIENT,
        User.is_active.is_(True)
    ).first()

    if not patient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active patient not found."
        )

    caregiver = db.query(User).filter(
        User.id == assignment_data.caregiver_id,
        User.role == UserRole.CAREGIVER,
        User.is_active.is_(True)
    ).first()

    if not caregiver:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Active caregiver not found."
        )

    existing_assignment = db.query(PatientCaregiverAssignment).filter(
        PatientCaregiverAssignment.patient_id == patient.id,
        PatientCaregiverAssignment.caregiver_id == caregiver.id,
        PatientCaregiverAssignment.is_active.is_(True)
    ).first()

    if existing_assignment:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This patient is already assigned to this caregiver."
        )

    new_assignment = PatientCaregiverAssignment(
        patient_id=patient.id,
        caregiver_id=caregiver.id,
        is_active=True
    )

    db.add(new_assignment)
    db.commit()
    db.refresh(new_assignment)

    return {
        "message": "Patient assigned to caregiver successfully.",
        "assignment": {
            "id": new_assignment.id,
            "patient_id": new_assignment.patient_id,
            "caregiver_id": new_assignment.caregiver_id,
            "is_active": new_assignment.is_active
        }
    }

@router.get("/caregiver/assigned-patients/{patient_id}")
def get_assigned_patient_details(
    patient_id: int,
    current_user: User = Depends(require_role(UserRole.CAREGIVER)),
    db: Session = Depends(get_db)
):
    result = (
        db.query(User, PatientProfile)
        .join(
            PatientCaregiverAssignment,
            PatientCaregiverAssignment.patient_id == User.id
        )
        .outerjoin(
            PatientProfile,
            PatientProfile.user_id == User.id
        )
        .filter(
            User.id == patient_id,
            User.role == UserRole.PATIENT,
            User.is_active.is_(True),
            PatientCaregiverAssignment.caregiver_id == current_user.id,
            PatientCaregiverAssignment.is_active.is_(True)
        )
        .first()
    )

    if not result:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Patient not found or not assigned to this caregiver."
        )

    patient, profile = result

    return {
        "message": "Patient details retrieved successfully.",
        "patient": {
            "id": patient.id,
            "full_name": patient.full_name,
            "email": patient.email,
            "phone": profile.phone if profile else None,
            "date_of_birth": profile.date_of_birth if profile else None,
            "gender": profile.gender if profile else None,
            "address": profile.address if profile else None,
            "emergency_contact": profile.emergency_contact if profile else None
        }
    }


# Admin: View all patient-caregiver assignments
@router.get("/assignments")
def get_all_assignments(
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db)
):
    Patient = aliased(User)
    Caregiver = aliased(User)

    results = (
        db.query(
            PatientCaregiverAssignment,
            Patient,
            Caregiver
        )
        .join(
            Patient,
            PatientCaregiverAssignment.patient_id == Patient.id
        )
        .join(
            Caregiver,
            PatientCaregiverAssignment.caregiver_id == Caregiver.id
        )
        .order_by(PatientCaregiverAssignment.id.desc())
        .all()
    )

    assignments = [
        {
            "assignment_id": assignment.id,
            "patient_id": patient.id,
            "patient_name": patient.full_name,
            "caregiver_id": caregiver.id,
            "caregiver_name": caregiver.full_name,
            "assigned_at": assignment.assigned_at,
            "is_active": assignment.is_active
        }
        for assignment, patient, caregiver in results
    ]

    return {
        "message": "Assignments retrieved successfully.",
        "assignments": assignments
    }


# Admin: Activate or deactivate an assignment
@router.patch("/assignments/{assignment_id}/status")
def update_assignment_status(
    assignment_id: int,
    status_data: UserStatusUpdate,
    current_user: User = Depends(require_role(UserRole.ADMIN)),
    db: Session = Depends(get_db)
):
    assignment = db.query(PatientCaregiverAssignment).filter(
        PatientCaregiverAssignment.id == assignment_id
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assignment not found."
        )

    # Before reactivating, verify both accounts are active
    if status_data.is_active:
        patient = db.query(User).filter(
            User.id == assignment.patient_id,
            User.role == UserRole.PATIENT,
            User.is_active.is_(True)
        ).first()

        caregiver = db.query(User).filter(
            User.id == assignment.caregiver_id,
            User.role == UserRole.CAREGIVER,
            User.is_active.is_(True)
        ).first()

        if not patient or not caregiver:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Both patient and caregiver accounts must be active."
            )

        # Prevent another active assignment for the same pair
        duplicate = db.query(PatientCaregiverAssignment).filter(
            PatientCaregiverAssignment.patient_id == assignment.patient_id,
            PatientCaregiverAssignment.caregiver_id == assignment.caregiver_id,
            PatientCaregiverAssignment.is_active.is_(True),
            PatientCaregiverAssignment.id != assignment.id
        ).first()

        if duplicate:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another active assignment already exists for this patient and caregiver."
            )

    assignment.is_active = status_data.is_active

    db.commit()
    db.refresh(assignment)

    return {
        "message": (
            "Assignment activated successfully."
            if assignment.is_active
            else "Assignment deactivated successfully."
        ),
        "assignment": {
            "id": assignment.id,
            "patient_id": assignment.patient_id,
            "caregiver_id": assignment.caregiver_id,
            "is_active": assignment.is_active
        }
    }
