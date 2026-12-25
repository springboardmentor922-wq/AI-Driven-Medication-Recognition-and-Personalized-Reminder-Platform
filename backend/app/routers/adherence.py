from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import User
from app.services.access_service import get_accessible_profile_ids, verify_profile_access
from app.services.adherence_service import (
    compute_adherence_summary,
    export_history_csv,
    get_medication_history,
)

router = APIRouter(prefix="/adherence", tags=["Adherence & History"])


@router.get("/summary")
def adherence_summary(
    patient_profile_id: int | None = Query(default=None),
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    return compute_adherence_summary(db, profile_ids, days=days)


@router.get("/history")
def medication_history(
    patient_profile_id: int | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    return {"history": get_medication_history(db, profile_ids, limit=limit)}


@router.get("/export.csv")
def export_adherence_csv(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)
    csv_text = export_history_csv(db, profile_ids)
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="pillsync_medication_history.csv"'},
    )
