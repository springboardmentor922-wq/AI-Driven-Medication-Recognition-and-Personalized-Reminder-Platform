
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import date
from app.database import get_db
from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.models.patient_profile import PatientProfile
from app.models.health_condition import HealthCondition


router = APIRouter(
    prefix="/patient/health-conditions",
    tags=["Patient Health Conditions"]
)

@router.post("/", status_code=status.HTTP_201_CREATED)
def create_health_condition(
    condition_data: dict,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    condition_name = condition_data.get("condition_name")

    if not condition_name or not condition_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Condition name is required."
        )
    diagnosed_on = condition_data.get("diagnosed_on")
    if diagnosed_on:
        try:
            diagnosed_on = date.fromisoformat(diagnosed_on)
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Invalid diagnosis date. Use YYYY-MM-DD."
        )

    condition = HealthCondition(
        patient_id=patient.patient_id,
        condition_name=condition_name.strip(),
        description=condition_data.get("description"),
        diagnosed_on=diagnosed_on
    )

    try:
        db.add(condition)
        db.commit()
        db.refresh(condition)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create health condition."
        )

    return {
        "message": "Health condition created successfully.",
        "condition_id": condition.condition_id,
        "condition_name": condition.condition_name,
        "description": condition.description,
        "diagnosed_on": condition.diagnosed_on
    }

@router.get("/")
def get_health_conditions(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    conditions = db.query(HealthCondition).filter(
        HealthCondition.patient_id == patient.patient_id
    ).order_by(
        HealthCondition.created_at.desc()
    ).all()

    return {
        "total_conditions": len(conditions),
        "health_conditions": [
            {
                "condition_id": condition.condition_id,
                "condition_name": condition.condition_name,
                "description": condition.description,
                "diagnosed_on": condition.diagnosed_on,
                "created_at": condition.created_at
            }
            for condition in conditions
        ]
    }

@router.put("/{condition_id}")
def update_health_condition(
    condition_id: int,
    condition_data: dict,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    condition = db.query(HealthCondition).filter(
        HealthCondition.condition_id == condition_id,
        HealthCondition.patient_id == patient.patient_id
    ).first()

    if not condition:
        raise HTTPException(
            status_code=404,
            detail="Health condition not found."
        )

    if "condition_name" in condition_data:
        name = condition_data["condition_name"]

        if not isinstance(name, str) or not name.strip():
            raise HTTPException(
                status_code=400,
                detail="Condition name cannot be empty."
            )

        condition.condition_name = name.strip()

    if "description" in condition_data:
        condition.description = condition_data["description"]

    if "diagnosed_on" in condition_data:
        diagnosed_on = condition_data["diagnosed_on"]

        if diagnosed_on:
            try:
                from datetime import date
                diagnosed_on = date.fromisoformat(diagnosed_on)
            except (ValueError, TypeError):
                raise HTTPException(
                    status_code=400,
                    detail="Invalid diagnosis date. Use YYYY-MM-DD."
                )

        condition.diagnosed_on = diagnosed_on

    try:
        db.commit()
        db.refresh(condition)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to update health condition."
        )

    return {
        "message": "Health condition updated successfully.",
        "condition_id": condition.condition_id,
        "condition_name": condition.condition_name,
        "description": condition.description,
        "diagnosed_on": condition.diagnosed_on
    }

@router.delete("/{condition_id}")
def delete_health_condition(
    condition_id: int,
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient")),
    db: Session = Depends(get_db)
):
    patient = db.query(PatientProfile).filter(
        PatientProfile.user_id == current_user.user_id
    ).first()

    if not patient:
        raise HTTPException(
            status_code=404,
            detail="Patient profile not found."
        )

    condition = db.query(HealthCondition).filter(
        HealthCondition.condition_id == condition_id,
        HealthCondition.patient_id == patient.patient_id
    ).first()

    if not condition:
        raise HTTPException(
            status_code=404,
            detail="Health condition not found."
        )

    try:
        db.delete(condition)
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to delete health condition."
        )

    return {
        "message": "Health condition deleted successfully.",
        "condition_id": condition_id
    }
