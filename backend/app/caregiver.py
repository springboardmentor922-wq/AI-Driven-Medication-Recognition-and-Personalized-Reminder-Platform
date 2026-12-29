from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import func

from .database import get_db
from .models import (
    User,
    CaregiverAssignment,
    Medicine,
    Schedule,
    Dose,
)
from .schemas import (
    CaregiverAssignmentCreate,
    CaregiverAssignmentResponse,
)
from .auth import get_current_user, require_roles


router = APIRouter(
    prefix="/caregivers",
    tags=["Caregiver Management"],
)


# --------------------------------------------------
# HELPER: VERIFY ACCEPTED CAREGIVER CONNECTION
# --------------------------------------------------

def verify_patient_access(
    caregiver_id: int,
    patient_id: int,
    db: Session
):
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == caregiver_id,
        CaregiverAssignment.patient_id == patient_id,
        CaregiverAssignment.status == "accepted",
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=403,
            detail="You do not have an accepted connection with this patient",
        )

    patient = db.query(User).filter(
        User.id == patient_id,
        User.role == "patient",
        User.is_active.is_(True),
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found"
        )

    return patient


# --------------------------------------------------
# SEARCH PATIENT BY REGISTERED EMAIL
# --------------------------------------------------

@router.get("/search-patients")
def search_patients(
    email: str = Query(..., min_length=3, max_length=254),
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
):
    email = email.strip().lower()

    patient = db.query(User).filter(
        func.lower(User.email) == email,
        User.role == "patient",
        User.is_active.is_(True),
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="No active patient found with this email address",
        )

    return {
        "patient_id": patient.id,
        "name": patient.name,
        "email": patient.email,
    }


# --------------------------------------------------
# CAREGIVER SENDS CONNECTION REQUEST
# --------------------------------------------------

@router.post(
    "/request",
    response_model=CaregiverAssignmentResponse
)
def send_request(
    request_data: CaregiverAssignmentCreate,
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
):
    patient = db.query(User).filter(
        User.id == request_data.patient_id,
        User.role == "patient",
        User.is_active.is_(True),
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient not found"
        )

    if patient.id == current_user.id:
        raise HTTPException(
            status_code=400,
            detail="You cannot send a request to yourself",
        )

    existing = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == current_user.id,
        CaregiverAssignment.patient_id == patient.id,
        CaregiverAssignment.status.in_(["pending", "accepted"]),
    ).first()

    if existing:
        raise HTTPException(
            status_code=400,
            detail="A request or connection already exists",
        )

    assignment = CaregiverAssignment(
        caregiver_id=current_user.id,
        patient_id=patient.id,
        status="pending",
    )

    db.add(assignment)
    db.commit()
    db.refresh(assignment)

    return assignment


# --------------------------------------------------
# PATIENT VIEWS INCOMING REQUESTS
# --------------------------------------------------

@router.get(
    "/requests",
    response_model=list[CaregiverAssignmentResponse]
)
def get_requests(
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    return db.query(CaregiverAssignment).filter(
        CaregiverAssignment.patient_id == current_user.id,
        CaregiverAssignment.status == "pending",
    ).all()


# --------------------------------------------------
# PATIENT ACCEPTS REQUEST
# --------------------------------------------------

@router.post(
    "/requests/{request_id}/accept",
    response_model=CaregiverAssignmentResponse,
)
def accept_request(
    request_id: int,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.id == request_id,
        CaregiverAssignment.patient_id == current_user.id,
        CaregiverAssignment.status == "pending",
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Pending caregiver request not found",
        )

    assignment.status = "accepted"

    db.commit()
    db.refresh(assignment)

    return assignment


# --------------------------------------------------
# PATIENT REJECTS REQUEST
# --------------------------------------------------

@router.post(
    "/requests/{request_id}/reject",
    response_model=CaregiverAssignmentResponse,
)
def reject_request(
    request_id: int,
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.id == request_id,
        CaregiverAssignment.patient_id == current_user.id,
        CaregiverAssignment.status == "pending",
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Pending caregiver request not found",
        )

    assignment.status = "rejected"

    db.commit()
    db.refresh(assignment)

    return assignment


# --------------------------------------------------
# CAREGIVER VIEWS CONNECTED PATIENTS
# --------------------------------------------------

@router.get("/patients")
def get_patients(
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
):
    assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.caregiver_id == current_user.id,
        CaregiverAssignment.status == "accepted",
    ).all()

    results = []

    for assignment in assignments:
        patient = db.query(User).filter(
            User.id == assignment.patient_id,
            User.is_active.is_(True),
        ).first()

        if patient:
            results.append({
                "assignment_id": assignment.id,
                "patient_id": patient.id,
                "name": patient.name,
                "email": patient.email,
            })

    return results


# --------------------------------------------------
# PATIENT VIEWS CONNECTED CAREGIVERS
# --------------------------------------------------

@router.get("/my-caregivers")
def get_my_caregivers(
    current_user: User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    assignments = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.patient_id == current_user.id,
        CaregiverAssignment.status == "accepted",
    ).all()

    results = []

    for assignment in assignments:
        caregiver = db.query(User).filter(
            User.id == assignment.caregiver_id,
            User.is_active.is_(True),
        ).first()

        if caregiver:
            results.append({
                "assignment_id": assignment.id,
                "caregiver_id": caregiver.id,
                "name": caregiver.name,
                "email": caregiver.email,
            })

    return results


# --------------------------------------------------
# CAREGIVER VIEWS PATIENT MEDICINES
# --------------------------------------------------

@router.get("/patients/{patient_id}/medicines")
def get_patient_medicines(
    patient_id: int,
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
):
    verify_patient_access(current_user.id, patient_id, db)

    medicines = db.query(Medicine).filter(
        Medicine.user_id == patient_id,
    ).order_by(Medicine.name.asc()).all()

    return [
        {
            "id": medicine.id,
            "name": medicine.name,
            "dosage": medicine.dosage,
            "medicine_type": medicine.medicine_type,
            "quantity": medicine.quantity,
            "units_per_dose": medicine.units_per_dose,
            "frequency": medicine.frequency,
            "disease": medicine.disease,
            "expiry_date": (
                medicine.expiry_date.isoformat()
                if medicine.expiry_date else None
            ),
        }
        for medicine in medicines
    ]


# --------------------------------------------------
# CAREGIVER VIEWS PATIENT SCHEDULES
# --------------------------------------------------

@router.get("/patients/{patient_id}/schedules")
def get_patient_schedules(
    patient_id: int,
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
):
    verify_patient_access(current_user.id, patient_id, db)

    schedules = db.query(Schedule).filter(
        Schedule.user_id == patient_id,
    ).order_by(Schedule.start_date.desc()).all()

    results = []

    for schedule in schedules:
        medicine = db.query(Medicine).filter(
            Medicine.id == schedule.medicine_id,
            Medicine.user_id == patient_id,
        ).first()

        times = schedule.times or []

        results.append({
            "id": schedule.id,
            "medicine_id": schedule.medicine_id,
            "medicine_name": medicine.name if medicine else None,
            "times": times,
            "time": ", ".join(times) if times else "Not specified",
            "repeat": schedule.repeat,
            "frequency": schedule.repeat,
            "start_date": (
                schedule.start_date.isoformat()
                if schedule.start_date else None
            ),
            "end_date": (
                schedule.end_date.isoformat()
                if schedule.end_date else None
            ),
            "is_active": schedule.is_active,
        })

    return results


# --------------------------------------------------
# CAREGIVER VIEWS PATIENT DOSE HISTORY
# --------------------------------------------------

@router.get("/patients/{patient_id}/doses")
def get_patient_doses(
    patient_id: int,
    current_user: User = Depends(require_roles("caregiver")),
    db: Session = Depends(get_db),
):
    verify_patient_access(current_user.id, patient_id, db)

    doses = db.query(Dose).filter(
        Dose.user_id == patient_id,
    ).order_by(Dose.scheduled_at.desc()).limit(200).all()

    results = []

    for dose in doses:
        schedule = db.query(Schedule).filter(
            Schedule.id == dose.schedule_id,
            Schedule.user_id == patient_id,
        ).first()

        medicine = None

        if schedule:
            medicine = db.query(Medicine).filter(
                Medicine.id == schedule.medicine_id,
                Medicine.user_id == patient_id,
            ).first()

        results.append({
            "id": dose.id,
            "schedule_id": dose.schedule_id,
            "medicine_name": medicine.name if medicine else None,
            "scheduled_at": (
                dose.scheduled_at.isoformat()
                if dose.scheduled_at else None
            ),
            "taken_at": (
                dose.taken_at.isoformat()
                if dose.taken_at else None
            ),
            "status": dose.status,
        })

    return results


# --------------------------------------------------
# EITHER PERSON CAN REMOVE THE CONNECTION
# --------------------------------------------------

@router.delete("/assignments/{assignment_id}")
def remove_connection(
    assignment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    assignment = db.query(CaregiverAssignment).filter(
        CaregiverAssignment.id == assignment_id,
    ).first()

    if not assignment:
        raise HTTPException(
            status_code=404,
            detail="Connection not found",
        )

    if current_user.id not in (
        assignment.caregiver_id,
        assignment.patient_id,
    ):
        raise HTTPException(
            status_code=403,
            detail="You cannot remove this connection",
        )

    db.delete(assignment)
    db.commit()

    return {
        "message": "Caregiver connection removed successfully"
    } 