from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models import User
from app.models.medication_dose_history import (
    MedicationDoseEvent,
    MedicationDoseHistory,
)
from app.schemas.history import (
    DoseHistoryDetail,
    DoseHistoryEvent,
    DoseHistoryListResponse,
    DoseHistorySummaryBucket,
    DoseHistorySummaryResponse,
    HistoryPeriod,
    HistoryStatus,
)


router = APIRouter(
    prefix="/api/history",
    tags=["Medication History"],
)


def require_patient(current_user: User):
    if current_user.role != "patient":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only patient accounts can access medication history.",
        )


def apply_history_filters(
    query,
    patient_id: int,
    history_status: HistoryStatus | None,
    medication_id: int | None,
    start_date: date | None,
    end_date: date | None,
):
    query = query.filter(
        MedicationDoseHistory.patient_id == patient_id
    )

    if history_status is not None:
        query = query.filter(
            MedicationDoseHistory.status == history_status
        )

    if medication_id is not None:
        query = query.filter(
            MedicationDoseHistory.medication_id == medication_id
        )

    if start_date is not None:
        start = datetime.combine(
            start_date, time.min, tzinfo=timezone.utc
        )
        query = query.filter(
            MedicationDoseHistory.scheduled_for >= start
        )

    if end_date is not None:
        end_exclusive = datetime.combine(
            end_date + timedelta(days=1),
            time.min,
            tzinfo=timezone.utc,
        )
        query = query.filter(
            MedicationDoseHistory.scheduled_for < end_exclusive
        )

    return query


@router.get("/", response_model=DoseHistoryListResponse)
def list_dose_history(
    history_status: HistoryStatus | None = Query(
        default=None, alias="status"
    ),
    medication_id: int | None = Query(default=None, gt=0),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=400,
            detail="start_date cannot be after end_date.",
        )

    query = apply_history_filters(
        db.query(MedicationDoseHistory),
        current_user.id,
        history_status,
        medication_id,
        start_date,
        end_date,
    )

    total = query.count()

    items = (
        query.order_by(
            MedicationDoseHistory.scheduled_for.desc(),
            MedicationDoseHistory.id.desc(),
        )
        .offset(offset)
        .limit(limit)
        .all()
    )

    return DoseHistoryListResponse(
        total=total,
        limit=limit,
        offset=offset,
        items=items,
    )


@router.get("/reports/summary", response_model=DoseHistorySummaryResponse)
def history_summary(
    period: HistoryPeriod = Query(default="daily"),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    medication_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    today = datetime.now(timezone.utc).date()
    effective_end = end_date or today
    effective_start = start_date or (effective_end - timedelta(days=29))

    if effective_start > effective_end:
        raise HTTPException(
            status_code=400,
            detail="start_date cannot be after end_date.",
        )

    query = apply_history_filters(
        db.query(MedicationDoseHistory),
        current_user.id,
        None,
        medication_id,
        effective_start,
        effective_end,
    )

    records = query.order_by(
        MedicationDoseHistory.scheduled_for.asc()
    ).all()

    counts = {
        "taken": 0,
        "missed": 0,
        "pending": 0,
        "snoozed": 0,
    }
    grouped = defaultdict(lambda: {
        "total": 0,
        "taken": 0,
        "missed": 0,
        "pending": 0,
        "snoozed": 0,
    })

    def bucket_key(record_date: date) -> str:
        if period == "daily":
            return record_date.isoformat()
        if period == "weekly":
            monday = record_date - timedelta(days=record_date.weekday())
            return monday.isoformat()
        return record_date.strftime("%Y-%m")

    for record in records:
        record_status = record.status
        if record_status not in counts:
            continue

        counts[record_status] += 1
        key = bucket_key(record.scheduled_for.date())
        grouped[key]["total"] += 1
        grouped[key][record_status] += 1

    buckets = [
        DoseHistorySummaryBucket(
            period=key,
            **values,
        )
        for key, values in sorted(grouped.items())
    ]

    return DoseHistorySummaryResponse(
        period_type=period,
        start_date=effective_start.isoformat(),
        end_date=effective_end.isoformat(),
        total=len(records),
        **counts,
        buckets=buckets,
    )


@router.get("/{history_id}", response_model=DoseHistoryDetail)
def get_dose_history(
    history_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    require_patient(current_user)

    record = (
        db.query(MedicationDoseHistory)
        .filter(
            MedicationDoseHistory.id == history_id,
            MedicationDoseHistory.patient_id == current_user.id,
        )
        .first()
    )

    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Medication history record not found.",
        )

    events = (
        db.query(MedicationDoseEvent)
        .filter(
            MedicationDoseEvent.history_id == record.id,
            MedicationDoseEvent.patient_id == current_user.id,
        )
        .order_by(
            MedicationDoseEvent.occurred_at.asc(),
            MedicationDoseEvent.id.asc(),
        )
        .all()
    )

    return DoseHistoryDetail(
        **{
            column.name: getattr(record, column.name)
            for column in MedicationDoseHistory.__table__.columns
        },
        events=events,
    )
