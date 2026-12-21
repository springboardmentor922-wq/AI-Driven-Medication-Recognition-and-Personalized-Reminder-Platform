from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models import User
from app.services.access_service import get_accessible_profile_ids, verify_profile_access
from app.services.analytics_service import (
    get_caregiver_monitoring_report,
    get_patient_dashboard_analytics,
)

router = APIRouter(prefix="/analytics", tags=["Analytics & Reporting"])


@router.get("/dashboard")
def patient_dashboard(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    return get_patient_dashboard_analytics(db, profile_ids)


@router.get("/caregiver-report")
def caregiver_monitoring_report(
    current_user: User = Depends(require_roles(["caregiver", "admin"])),
    db: Session = Depends(get_db),
):
    return get_caregiver_monitoring_report(db, current_user)
