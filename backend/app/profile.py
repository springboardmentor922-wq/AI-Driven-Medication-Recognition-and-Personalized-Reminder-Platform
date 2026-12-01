from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from . import models, schemas
from .database import get_db
from .deps import get_current_user

router = APIRouter(tags=["Profile"])

def build_profile(user, db):
    data = {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role.name,
    }
    if user.role.name == "patient":
        p = db.query(models.PatientProfile).filter(
            models.PatientProfile.user_id == user.id).first()
        if p:
            data.update(phone=p.phone, date_of_birth=p.date_of_birth, gender=p.gender)
    else:
        c = db.query(models.CaregiverProfile).filter(
            models.CaregiverProfile.user_id == user.id).first()
        if c:
            data.update(phone=c.phone,
                        relationship_to_patient=c.relationship_to_patient)
    return data

@router.get("/me", response_model=schemas.ProfileOut)
def me(user=Depends(get_current_user), db: Session = Depends(get_db)):
    return build_profile(user, db)

@router.put("/me/profile", response_model=schemas.ProfileOut)
def update_profile(data: schemas.ProfileUpdate,
                   user=Depends(get_current_user),
                   db: Session = Depends(get_db)):
    if user.role.name == "patient":
        p = db.query(models.PatientProfile).filter(
            models.PatientProfile.user_id == user.id).first()
        if not p:
            p = models.PatientProfile(user_id=user.id)
            db.add(p)
        if data.phone is not None:
            p.phone = data.phone
        if data.date_of_birth is not None:
            p.date_of_birth = data.date_of_birth
        if data.gender is not None:
            p.gender = data.gender
    else:
        c = db.query(models.CaregiverProfile).filter(
            models.CaregiverProfile.user_id == user.id).first()
        if not c:
            c = models.CaregiverProfile(user_id=user.id)
            db.add(c)
        if data.phone is not None:
            c.phone = data.phone
        if data.relationship_to_patient is not None:
            c.relationship_to_patient = data.relationship_to_patient
    db.commit()
    return build_profile(user, db)

@router.post("/health-conditions", response_model=schemas.HealthConditionOut)
def add_condition(data: schemas.HealthConditionCreate,
                  user=Depends(get_current_user),
                  db: Session = Depends(get_db)):
    if user.role.name != "patient":
        raise HTTPException(status_code=403, detail="Only patients can add conditions")
    hc = models.HealthCondition(
        patient_id=user.id,
        condition_name=data.condition_name,
        notes=data.notes,
    )
    db.add(hc)
    db.commit()
    db.refresh(hc)
    return hc

@router.get("/health-conditions", response_model=list[schemas.HealthConditionOut])
def list_conditions(user=Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(models.HealthCondition).filter(
        models.HealthCondition.patient_id == user.id).all()

@router.post("/caregivers/assign")
def assign_caregiver(data: schemas.AssignCaregiver,
                     user=Depends(get_current_user),
                     db: Session = Depends(get_db)):
    if user.role.name != "patient":
        raise HTTPException(status_code=403, detail="Only patients can assign caregivers")

    caregiver = db.query(models.User).filter(
        models.User.email == data.caregiver_email).first()
    if not caregiver or caregiver.role.name != "caregiver":
        raise HTTPException(status_code=404, detail="Caregiver not found")

    existing = db.query(models.CaregiverAssignment).filter(
        models.CaregiverAssignment.patient_id == user.id,
        models.CaregiverAssignment.caregiver_id == caregiver.id).first()
    if existing:
        raise HTTPException(status_code=400, detail="Caregiver already assigned")

    db.add(models.CaregiverAssignment(patient_id=user.id, caregiver_id=caregiver.id))
    db.commit()
    return {"message": "Caregiver assigned"}

@router.get("/caregivers/my-patients")
def my_patients(user=Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role.name != "caregiver":
        raise HTTPException(status_code=403, detail="Only caregivers can view this")
    rows = db.query(models.CaregiverAssignment).filter(
        models.CaregiverAssignment.caregiver_id == user.id).all()
    result = []
    for r in rows:
        patient = db.query(models.User).filter(models.User.id == r.patient_id).first()
        result.append({"id": patient.id, "full_name": patient.full_name, "email": patient.email})
    return result