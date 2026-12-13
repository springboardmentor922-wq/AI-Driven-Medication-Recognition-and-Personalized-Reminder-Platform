from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from . import models
from .database import get_db
from .deps import get_current_user


def require_role(role_name: str):
    def checker(user: models.User = Depends(get_current_user)):
        if user.role.name != role_name:
            raise HTTPException(status_code=403, detail="Access denied")
        return user
    return checker


router = APIRouter(tags=["Admin & Caregiver"])


class AssignRequest(BaseModel):
    caregiver_id: int
    patient_id: int


# ---------------- ADMIN ----------------

@router.get("/admin/users")
def list_users(
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role("admin")),
):
    users = db.query(models.User).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role.name,
        }
        for u in users
    ]


@router.post("/admin/assign")
def assign_caregiver(
    data: AssignRequest,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role("admin")),
):
    caregiver = db.query(models.User).filter(models.User.id == data.caregiver_id).first()
    patient = db.query(models.User).filter(models.User.id == data.patient_id).first()

    if not caregiver or caregiver.role.name != "caregiver":
        raise HTTPException(status_code=400, detail="Invalid caregiver id")
    if not patient or patient.role.name != "patient":
        raise HTTPException(status_code=400, detail="Invalid patient id")

    exists = (
        db.query(models.CaregiverAssignment)
        .filter(
            models.CaregiverAssignment.caregiver_id == data.caregiver_id,
            models.CaregiverAssignment.patient_id == data.patient_id,
        )
        .first()
    )
    if exists:
        raise HTTPException(status_code=400, detail="Already assigned")

    db.add(
        models.CaregiverAssignment(
            caregiver_id=data.caregiver_id, patient_id=data.patient_id
        )
    )
    db.commit()
    return {"message": "Caregiver assigned successfully"}


@router.get("/admin/assignments")
def list_assignments(
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role("admin")),
):
    rows = db.query(models.CaregiverAssignment).all()
    result = []
    for r in rows:
        cg = db.query(models.User).filter(models.User.id == r.caregiver_id).first()
        pt = db.query(models.User).filter(models.User.id == r.patient_id).first()
        result.append(
            {
                "id": r.id,
                "caregiver": cg.full_name if cg else None,
                "patient": pt.full_name if pt else None,
            }
        )
    return result


# ---------------- CAREGIVER ----------------

@router.get("/caregiver/patients")
def my_patients(
    db: Session = Depends(get_db),
    caregiver: models.User = Depends(require_role("caregiver")),
):
    rows = (
        db.query(models.CaregiverAssignment)
        .filter(models.CaregiverAssignment.caregiver_id == caregiver.id)
        .all()
    )
    patients = []
    for r in rows:
        p = db.query(models.User).filter(models.User.id == r.patient_id).first()
        if p:
            patients.append({"id": p.id, "full_name": p.full_name, "email": p.email})
    return patients