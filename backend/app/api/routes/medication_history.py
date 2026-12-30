from calendar import monthrange
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import and_, case, func, select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.medication_dose_reminder import MedicationDoseReminder
from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.models.user import User, UserRole
from app.schemas.medication_analytics import MedicationAdherenceReport
from app.schemas.medication_history import (
    MedicationHistoryEntry,
    MedicationHistoryResponse,
    MedicationHistorySummary,
)
from app.services.medication_analytics import build_medication_adherence_report

router = APIRouter(
    prefix="/patients/me/medication-history",
    tags=["medication history"],
)

HistoryRange = Literal["daily", "weekly", "monthly", "custom"]
HistoryStatus = Literal["taken", "missed", "pending", "postponed", "all"]


def _range_bounds(
    time_range: HistoryRange,
    now: datetime,
    start_date: date | None,
    end_date: date | None,
) -> tuple[datetime, datetime]:
    if time_range == "custom":
        if start_date is None or end_date is None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Custom history ranges require start_date and end_date.",
            )
        if end_date < start_date:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="end_date must be on or after start_date.",
            )
        first_day = start_date
        after_last_day = end_date + timedelta(days=1)
    else:
        if start_date is not None or end_date is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="start_date and end_date are only valid for a custom range.",
            )
        today = now.date()
        if time_range == "daily":
            first_day = today
            after_last_day = today + timedelta(days=1)
        elif time_range == "weekly":
            first_day = today - timedelta(days=today.weekday())
            after_last_day = first_day + timedelta(days=7)
        else:
            first_day = today.replace(day=1)
            after_last_day = first_day.replace(
                day=monthrange(first_day.year, first_day.month)[1]
            ) + timedelta(days=1)

    local_timezone = now.tzinfo
    if local_timezone is None or now.utcoffset() is None:
        raise ValueError("The history clock must be timezone-aware.")
    return (
        datetime.combine(first_day, time.min, tzinfo=local_timezone).astimezone(
            timezone.utc
        ),
        datetime.combine(after_last_day, time.min, tzinfo=local_timezone).astimezone(
            timezone.utc
        ),
    )


def _entry(history: MedicationHistory, *, postponed: bool = False) -> MedicationHistoryEntry:
    return MedicationHistoryEntry(
        id=history.id,
        patient_id=history.patient_id,
        medicine_id=history.medicine_id,
        schedule_id=history.schedule_id,
        reminder_id=history.reminder_id,
        scheduled_at=history.scheduled_at,
        medicine_name=history.medicine_name,
        dosage_snapshot=history.dosage_snapshot,
        status=history.status,
        action_at=history.action_at,
        notes=history.notes,
        postponed=postponed,
    )


def _backfill_history(db: Session, patient_id: int) -> None:
    missing_rows = db.execute(
        select(
            MedicationDoseReminder,
            Medicine.medicine_name,
            MedicationSchedule.dosage_per_dose,
        )
        .join(Medicine, Medicine.id == MedicationDoseReminder.medicine_id)
        .join(MedicationSchedule, MedicationSchedule.id == MedicationDoseReminder.schedule_id)
        .outerjoin(MedicationHistory, MedicationHistory.reminder_id == MedicationDoseReminder.id)
        .where(
            MedicationDoseReminder.patient_id == patient_id,
            MedicationHistory.id.is_(None),
        )
    ).all()
    if missing_rows:
        db.add_all(
            MedicationHistory(
                patient_id=reminder.patient_id,
                medicine_id=reminder.medicine_id,
                schedule_id=reminder.schedule_id,
                reminder_id=reminder.id,
                scheduled_at=reminder.scheduled_at,
                medicine_name=medicine_name,
                dosage_snapshot=dosage_per_dose,
                status="pending" if reminder.status == "snoozed" else reminder.status,
                action_at=reminder.action_at,
            )
            for reminder, medicine_name, dosage_per_dose in missing_rows
        )
        db.commit()


@router.get("/analytics", response_model=MedicationAdherenceReport)
def get_medication_adherence_analytics(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    time_range: Annotated[HistoryRange, Query()] = "daily",
    start_date: date | None = None,
    end_date: date | None = None,
    medicine_id: Annotated[int | None, Query(gt=0)] = None,
) -> MedicationAdherenceReport:
    now = datetime.now().astimezone()
    range_start, range_end = _range_bounds(time_range, now, start_date, end_date)
    first_day = range_start.astimezone(now.tzinfo).date()
    last_day = range_end.astimezone(now.tzinfo).date() - timedelta(days=1)
    if (last_day - first_day).days > 365:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Adherence analytics ranges cannot exceed 366 days.",
        )
    _backfill_history(db, current_user.id)
    return build_medication_adherence_report(
        db, current_user.id, first_day, last_day,
        period=time_range, now=now, medicine_id=medicine_id,
    )


@router.get("", response_model=MedicationHistoryResponse)
def get_medication_history(
    current_user: Annotated[User, Depends(require_roles(UserRole.PATIENT))],
    db: Annotated[Session, Depends(get_db)],
    time_range: Annotated[HistoryRange, Query()] = "daily",
    start_date: date | None = None,
    end_date: date | None = None,
    history_status: Annotated[HistoryStatus, Query(alias="status")] = "all",
    medicine_id: Annotated[int | None, Query(gt=0)] = None,
) -> MedicationHistoryResponse:
    now = datetime.now().astimezone()
    range_start, range_end = _range_bounds(
        time_range,
        now,
        start_date,
        end_date,
    )

    _backfill_history(db, current_user.id)

    filters = [
        MedicationHistory.patient_id == current_user.id,
        MedicationHistory.scheduled_at >= range_start,
        MedicationHistory.scheduled_at < range_end,
        MedicationHistory.scheduled_at <= now.astimezone(timezone.utc),
    ]
    if medicine_id is not None:
        filters.append(MedicationHistory.medicine_id == medicine_id)

    summary_row = db.execute(
        select(
            func.count(MedicationHistory.id),
            func.coalesce(func.sum(case((MedicationHistory.status == "taken", 1), else_=0)), 0),
            func.coalesce(func.sum(case((MedicationHistory.status == "missed", 1), else_=0)), 0),
            func.coalesce(func.sum(case((and_(MedicationHistory.status == "pending", MedicationDoseReminder.snooze_count == 0), 1), else_=0)), 0),
            func.coalesce(func.sum(case((and_(MedicationHistory.status == "pending", MedicationDoseReminder.snooze_count > 0), 1), else_=0)), 0),
        )
        .join(MedicationDoseReminder, MedicationDoseReminder.id == MedicationHistory.reminder_id)
        .where(*filters)
    ).one()

    items_statement = select(MedicationHistory).where(*filters)
    if history_status in {"taken", "missed"}:
        items_statement = items_statement.where(MedicationHistory.status == history_status)
    elif history_status == "pending":
        items_statement = items_statement.join(
            MedicationDoseReminder,
            MedicationDoseReminder.id == MedicationHistory.reminder_id,
        ).where(
            MedicationHistory.status == "pending",
            MedicationDoseReminder.snooze_count == 0,
        )
    elif history_status == "postponed":
        items_statement = items_statement.join(
            MedicationDoseReminder,
            MedicationDoseReminder.id == MedicationHistory.reminder_id,
        ).where(
            MedicationHistory.status == "pending",
            MedicationDoseReminder.snooze_count > 0,
        )
    items = db.scalars(
        items_statement.order_by(
            MedicationHistory.scheduled_at.desc(),
            MedicationHistory.id.desc(),
        )
    ).all()
    item_ids = [item.id for item in items]
    postponed_ids = set()
    if item_ids:
        postponed_ids = set(db.scalars(
            select(MedicationHistory.id)
            .join(MedicationDoseReminder, MedicationDoseReminder.id == MedicationHistory.reminder_id)
            .where(
                MedicationHistory.id.in_(item_ids),
                MedicationHistory.status == "pending",
                MedicationDoseReminder.snooze_count > 0,
            )
        ))

    return MedicationHistoryResponse(
        items=[_entry(history, postponed=history.id in postponed_ids) for history in items],
        summary=MedicationHistorySummary(
            total=summary_row[0],
            taken=summary_row[1],
            missed=summary_row[2],
            pending=summary_row[3],
            postponed=summary_row[4],
        ),
    )
