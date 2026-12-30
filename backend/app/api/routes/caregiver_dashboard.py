import logging
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.db.session import get_db
from app.models.caregiver_assignment import CaregiverAssignment
from app.models.health_condition import HealthCondition
from app.models.medication_history import MedicationHistory
from app.models.medication_schedule import MedicationSchedule
from app.models.medicine import Medicine
from app.models.medicine_scan import MedicineScan
from app.models.patient_profile import PatientProfile
from app.models.user import User, UserRole
from app.services.refill_prediction import predict_medicine_refill
from app.schemas.caregiver_dashboard import (
    CaregiverDashboardCondition,
    CaregiverDashboardDose,
    CaregiverDashboardMedicine,
    CaregiverDashboardMedicineScan,
    CaregiverDashboardPatient,
    CaregiverDashboardRefillAlert,
    CaregiverDashboardResponse,
    CaregiverDashboardSchedule,
    CaregiverDashboardSummary,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/caregivers", tags=["caregiver dashboard"])

def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None or value.utcoffset() is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _is_scheduled_today(schedule: MedicationSchedule, today: date) -> bool:
    if not schedule.is_active or schedule.start_date > today:
        return False
    if schedule.end_date is not None and schedule.end_date < today:
        return False
    if schedule.repeat_type == "selected_days":
        return today.strftime("%A").lower() in schedule.repeat_days
    return True


def _age_on(date_of_birth: date | None, today: date) -> int | None:
    if date_of_birth is None:
        return None
    return today.year - date_of_birth.year - (
        (today.month, today.day) < (date_of_birth.month, date_of_birth.day)
    )


@router.get("/me/dashboard", response_model=CaregiverDashboardResponse)
def get_my_caregiver_dashboard(
    current_user: Annotated[User, Depends(require_roles(UserRole.CAREGIVER))],
    db: Annotated[Session, Depends(get_db)],
) -> CaregiverDashboardResponse:
    assignments = db.scalars(
        select(CaregiverAssignment)
        .where(CaregiverAssignment.caregiver_id == current_user.id)
        .order_by(CaregiverAssignment.assigned_at.desc())
    ).all()
    patient_ids = [
        assignment.patient_id
        for assignment in assignments
        if assignment.patient_id is not None
    ]
    if not patient_ids:
        return CaregiverDashboardResponse(
            patients=[],
            today_schedules=[],
            refill_alerts=[],
            summary=CaregiverDashboardSummary(
                assigned_patients=0,
                doses_taken_today=0,
                missed_doses_today=0,
                total_doses_today=0,
                refill_alerts=0,
            ),
        )

    patients = db.scalars(
        select(User)
        .where(User.id.in_(patient_ids), User.role == UserRole.PATIENT)
        .order_by(User.full_name)
    ).all()
    profiles = {
        profile.patient_id: profile
        for profile in db.scalars(
            select(PatientProfile).where(PatientProfile.patient_id.in_(patient_ids))
        )
    }
    conditions = db.scalars(
        select(HealthCondition)
        .where(HealthCondition.patient_id.in_(patient_ids))
        .order_by(HealthCondition.name)
    ).all()
    medicines = db.scalars(
        select(Medicine)
        .where(Medicine.patient_id.in_(patient_ids))
        .order_by(Medicine.medicine_name)
    ).all()
    medicine_scans = db.scalars(
        select(MedicineScan)
        .where(MedicineScan.patient_id.in_(patient_ids))
        .order_by(MedicineScan.scanned_at.desc(), MedicineScan.id.desc())
    ).all()
    schedules = db.scalars(
        select(MedicationSchedule)
        .where(MedicationSchedule.patient_id.in_(patient_ids))
        .order_by(MedicationSchedule.id)
    ).all()

    local_now = datetime.now().astimezone()
    today = local_now.date()
    tomorrow = today + timedelta(days=1)
    local_zone = local_now.tzinfo
    if local_zone is None:
        raise ValueError("The caregiver dashboard clock must be timezone-aware.")
    start_utc = datetime.combine(today, time.min, tzinfo=local_zone).astimezone(
        timezone.utc
    )
    end_utc = datetime.combine(tomorrow, time.min, tzinfo=local_zone).astimezone(
        timezone.utc
    )
    histories = db.scalars(
        select(MedicationHistory)
        .where(
            MedicationHistory.patient_id.in_(patient_ids),
            MedicationHistory.scheduled_at >= start_utc,
            MedicationHistory.scheduled_at < end_utc,
        )
        .order_by(MedicationHistory.scheduled_at)
    ).all()

    prediction_histories: list[MedicationHistory] = []
    if medicines:
        earliest_quantity_update = min(
            medicine.quantity_updated_at for medicine in medicines
        )
        prediction_histories = db.scalars(
            select(MedicationHistory).where(
                MedicationHistory.patient_id.in_(patient_ids),
                MedicationHistory.medicine_id.in_([medicine.id for medicine in medicines]),
                MedicationHistory.action_at > earliest_quantity_update,
                MedicationHistory.action_at <= datetime.now(timezone.utc),
            )
        ).all()

    patient_by_id = {patient.id: patient for patient in patients}
    medicine_by_id = {medicine.id: medicine for medicine in medicines}
    scans_by_medicine: dict[int, list[CaregiverDashboardMedicineScan]] = {}
    for scan in medicine_scans:
        scans_by_medicine.setdefault(scan.medicine_id, []).append(
            CaregiverDashboardMedicineScan(
                id=scan.id,
                brand_name=scan.brand_name,
                strength=scan.strength_snapshot,
                expiry_date=scan.expiry_date,
                batch_number=scan.batch_number,
                manufacturer=scan.manufacturer,
                scan_source=scan.scan_source,
                scanned_at=scan.scanned_at,
            )
        )
    conditions_by_patient: dict[int, list[CaregiverDashboardCondition]] = {
        patient_id: [] for patient_id in patient_ids
    }
    for condition in conditions:
        conditions_by_patient.setdefault(condition.patient_id, []).append(
            CaregiverDashboardCondition(
                id=condition.id,
                name=condition.name,
                details=condition.details,
            )
        )

    schedules_by_patient: dict[int, list[MedicationSchedule]] = {
        patient_id: [] for patient_id in patient_ids
    }
    schedules_by_medicine: dict[int, list[MedicationSchedule]] = {}
    for schedule in schedules:
        schedules_by_patient.setdefault(schedule.patient_id, []).append(schedule)
        schedules_by_medicine.setdefault(schedule.medicine_id, []).append(schedule)

    histories_by_medicine: dict[int, list[MedicationHistory]] = {}
    for history in prediction_histories:
        histories_by_medicine.setdefault(history.medicine_id, []).append(history)

    refill_alerts: list[CaregiverDashboardRefillAlert] = []
    dashboard_medicines_by_patient: dict[int, list[CaregiverDashboardMedicine]] = {
        patient_id: [] for patient_id in patient_ids
    }
    for medicine in medicines:
        prediction = predict_medicine_refill(
            medicine,
            schedules_by_medicine.get(medicine.id, []),
            histories_by_medicine.get(medicine.id, []),
        )
        remaining_days = prediction["remaining_days"]
        available_quantity = prediction["available_quantity"]
        depletion_date = prediction["estimated_depletion_date"]
        dashboard_medicines_by_patient.setdefault(medicine.patient_id, []).append(
            CaregiverDashboardMedicine(
                id=medicine.id,
                medicine_name=medicine.medicine_name,
                medicine_type=medicine.medicine_type,
                dosage=medicine.dosage,
                total_quantity=float(medicine.total_quantity),
                quantity_unit=medicine.quantity_unit,
                is_active=medicine.is_active,
                available_quantity=(
                    float(available_quantity)
                    if available_quantity is not None
                    else None
                ),
                confirmed_consumed_quantity=float(
                    prediction["confirmed_consumed_quantity"]
                ),
                estimated_daily_consumption=(
                    float(prediction["estimated_daily_consumption"])
                    if prediction["estimated_daily_consumption"] is not None
                    else None
                ),
                remaining_days=(
                    float(remaining_days) if remaining_days is not None else None
                ),
                estimated_depletion_date=depletion_date,
                refill_status=prediction["refill_status"],
                prediction_note=prediction["prediction_note"],
                scan_history=scans_by_medicine.get(medicine.id, []),
            )
        )
        patient = patient_by_id.get(medicine.patient_id)
        if (
            prediction["refill_status"] in {"running_low", "refill_required", "out_of_stock"}
            and remaining_days is not None
            and available_quantity is not None
            and depletion_date is not None
            and medicine.quantity_unit is not None
            and patient is not None
        ):
            refill_alerts.append(
                CaregiverDashboardRefillAlert(
                    patient_id=patient.id,
                    patient_name=patient.full_name,
                    medicine_id=medicine.id,
                    medicine_name=medicine.medicine_name,
                    total_quantity=float(medicine.total_quantity),
                    remaining_days=float(remaining_days),
                    available_quantity=float(available_quantity),
                    quantity_unit=medicine.quantity_unit,
                    estimated_depletion_date=depletion_date,
                    refill_status=prediction["refill_status"],
                )
            )

    dashboard_patients = [
        CaregiverDashboardPatient(
            patient_id=patient.id,
            full_name=patient.full_name,
            email=patient.email,
            age=_age_on(
                profiles[patient.id].date_of_birth
                if patient.id in profiles
                else None,
                today,
            ),
            conditions=conditions_by_patient.get(patient.id, []),
            medicines=dashboard_medicines_by_patient.get(patient.id, []),
            schedules=[
                CaregiverDashboardSchedule(
                    id=schedule.id,
                    medicine_id=schedule.medicine_id,
                    dosage_per_dose=schedule.dosage_per_dose,
                    frequency=schedule.frequency,
                    scheduled_times=[
                        time.fromisoformat(stored_time)
                        for stored_time in schedule.scheduled_times
                    ],
                    start_date=schedule.start_date,
                    end_date=schedule.end_date,
                    repeat_type=schedule.repeat_type,
                    repeat_days=schedule.repeat_days,
                    is_active=schedule.is_active,
                )
                for schedule in schedules_by_patient.get(patient.id, [])
            ],
        )
        for patient in patients
    ]

    today_doses_by_key: dict[tuple[int, datetime], CaregiverDashboardDose] = {}
    for history in histories:
        patient = patient_by_id.get(history.patient_id)
        if patient is None:
            continue
        scheduled_at = _as_utc(history.scheduled_at)
        key = (history.schedule_id, scheduled_at)
        today_doses_by_key[key] = CaregiverDashboardDose(
            id=f"{history.schedule_id}:{scheduled_at.isoformat()}",
            patient_id=patient.id,
            patient_name=patient.full_name,
            schedule_id=history.schedule_id,
            medicine_id=history.medicine_id,
            medicine_name=history.medicine_name,
            dosage=history.dosage_snapshot,
            scheduled_at=scheduled_at,
            status=history.status,
            action_at=(
                _as_utc(history.action_at)
                if history.action_at is not None
                else None
            ),
        )

    for schedule in schedules:
        medicine = medicine_by_id.get(schedule.medicine_id)
        patient = patient_by_id.get(schedule.patient_id)
        if (
            medicine is None
            or patient is None
            or not medicine.is_active
            or not _is_scheduled_today(schedule, today)
        ):
            continue
        for stored_time in schedule.scheduled_times:
            try:
                scheduled_time = time.fromisoformat(stored_time)
            except (TypeError, ValueError):
                logger.error(
                    "Skipping invalid scheduled time %r for caregiver dashboard schedule %s.",
                    stored_time,
                    schedule.id,
                )
                continue
            if scheduled_time.tzinfo is not None:
                logger.error(
                    "Skipping timezone-aware scheduled time %r for caregiver dashboard schedule %s.",
                    stored_time,
                    schedule.id,
                )
                continue
            scheduled_at = datetime.combine(
                today,
                scheduled_time,
                tzinfo=local_zone,
            ).astimezone(timezone.utc)
            key = (schedule.id, scheduled_at)
            if key in today_doses_by_key:
                continue
            today_doses_by_key[key] = CaregiverDashboardDose(
                id=f"{schedule.id}:{scheduled_at.isoformat()}",
                patient_id=patient.id,
                patient_name=patient.full_name,
                schedule_id=schedule.id,
                medicine_id=medicine.id,
                medicine_name=medicine.medicine_name,
                dosage=schedule.dosage_per_dose,
                scheduled_at=scheduled_at,
                status="pending",
                action_at=None,
            )

    today_schedules = sorted(
        today_doses_by_key.values(),
        key=lambda dose: (dose.scheduled_at, dose.patient_name.casefold()),
    )
    taken_today = sum(dose.status == "taken" for dose in today_schedules)
    missed_today = sum(dose.status == "missed" for dose in today_schedules)

    return CaregiverDashboardResponse(
        patients=dashboard_patients,
        today_schedules=today_schedules,
        refill_alerts=refill_alerts,
        summary=CaregiverDashboardSummary(
            assigned_patients=len(dashboard_patients),
            doses_taken_today=taken_today,
            missed_doses_today=missed_today,
            total_doses_today=len(today_schedules),
            refill_alerts=len(refill_alerts),
        ),
    )
