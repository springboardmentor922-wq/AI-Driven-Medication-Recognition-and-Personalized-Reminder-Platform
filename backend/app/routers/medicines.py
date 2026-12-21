import json
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models import DosageSchedule, Medicine, Prescription, StockTransaction, User
from app.schemas import (
    DISEASE_CATEGORIES,
    DosageScheduleCreate,
    DosageScheduleResponse,
    MedicineCreate,
    MedicineResponse,
    MedicineUpdate,
    PrescriptionCreate,
    PrescriptionResponse,
    StockUpdateRequest,
)
from app.services.access_service import (
    get_accessible_profile_ids,
    record_audit_log,
    verify_profile_access,
)
from app.services.refill_engine_service import evaluate_and_notify_low_stock

router = APIRouter(tags=["Medicines & Prescriptions"])

SLOT_DEFAULT_TIMES = {
    "morning": "08:00",
    "afternoon": "13:00",
    "night": "21:00",
    "custom": "10:00",
}


def _serialize_schedule(s: DosageSchedule) -> DosageScheduleResponse:
    try:
        days = json.loads(s.days_of_week_json or "[]")
    except Exception:
        days = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
    return DosageScheduleResponse(
        id=s.id,
        medicine_id=s.medicine_id,
        time_slot=s.time_slot,
        scheduled_time=s.scheduled_time,
        days_of_week=days,
        repeat_interval_minutes=s.repeat_interval_minutes,
        max_repeats=s.max_repeats,
        is_active=s.is_active,
    )


def _serialize_medicine(m: Medicine) -> MedicineResponse:
    return MedicineResponse(
        id=m.id,
        patient_profile_id=m.patient_profile_id,
        prescription_id=m.prescription_id,
        name=m.name,
        generic_name=m.generic_name,
        dosage=m.dosage,
        form=m.form,
        disease_category=m.disease_category,
        initial_quantity=m.initial_quantity,
        current_stock=m.current_stock,
        quantity_per_dose=m.quantity_per_dose,
        low_stock_threshold_days=m.low_stock_threshold_days,
        instructions=m.instructions,
        start_date=m.start_date,
        end_date=m.end_date,
        is_active=m.is_active,
        schedules=[_serialize_schedule(s) for s in m.schedules],
        created_at=m.created_at,
    )


@router.get("/medicines/categories")
def get_disease_categories():
    return {"categories": DISEASE_CATEGORIES}


@router.get("/medicines", response_model=list[MedicineResponse])
def list_medicines(
    patient_profile_id: int | None = Query(default=None),
    disease_category: str | None = Query(default=None),
    active_only: bool = Query(default=True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    if not profile_ids:
        return []

    query = db.query(Medicine).filter(Medicine.patient_profile_id.in_(profile_ids))
    if disease_category:
        query = query.filter(Medicine.disease_category == disease_category)
    if active_only:
        query = query.filter(Medicine.is_active.is_(True))

    medicines = query.order_by(Medicine.created_at.desc()).all()
    return [_serialize_medicine(m) for m in medicines]


@router.post("/medicines", response_model=MedicineResponse, status_code=status.HTTP_201_CREATED)
def create_medicine(
    payload: MedicineCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_profile_access(db, current_user, payload.patient_profile_id, require_write=True)

    current_stock = payload.current_stock if payload.current_stock is not None else payload.initial_quantity
    med = Medicine(
        patient_profile_id=payload.patient_profile_id,
        prescription_id=payload.prescription_id,
        name=payload.name,
        generic_name=payload.generic_name,
        dosage=payload.dosage,
        form=payload.form,
        disease_category=payload.disease_category,
        initial_quantity=payload.initial_quantity,
        current_stock=current_stock,
        quantity_per_dose=payload.quantity_per_dose,
        low_stock_threshold_days=payload.low_stock_threshold_days,
        instructions=payload.instructions,
        start_date=payload.start_date,
        end_date=payload.end_date,
    )
    db.add(med)
    db.flush()

    schedules_to_add = payload.schedules or [
        DosageScheduleCreate(time_slot="morning", scheduled_time="08:00")
    ]
    for sched in schedules_to_add:
        db.add(
            DosageSchedule(
                medicine_id=med.id,
                time_slot=sched.time_slot,
                scheduled_time=sched.scheduled_time or SLOT_DEFAULT_TIMES.get(sched.time_slot, "08:00"),
                days_of_week_json=json.dumps(sched.days_of_week),
                repeat_interval_minutes=sched.repeat_interval_minutes,
                max_repeats=sched.max_repeats,
                is_active=sched.is_active,
            )
        )

    db.add(
        StockTransaction(
            medicine_id=med.id,
            change_amount=current_stock,
            reason="initial",
            balance_after=current_stock,
            recorded_by_user_id=current_user.id,
            notes="Initial medicine stock registered",
        )
    )
    record_audit_log(
        db, current_user.id, "MEDICINE_CREATED", "medicine", med.id, {"name": med.name}
    )
    db.flush()
    evaluate_and_notify_low_stock(db, med)
    db.commit()
    db.refresh(med)
    return _serialize_medicine(med)


@router.put("/medicines/{medicine_id}", response_model=MedicineResponse)
def update_medicine(
    medicine_id: int,
    payload: MedicineUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")
    verify_profile_access(db, current_user, med.patient_profile_id, require_write=True)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(med, field, value)

    db.flush()
    evaluate_and_notify_low_stock(db, med)
    db.commit()
    db.refresh(med)
    return _serialize_medicine(med)


@router.post("/medicines/{medicine_id}/stock", response_model=MedicineResponse)
def refill_medicine_stock(
    medicine_id: int,
    payload: StockUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")
    verify_profile_access(db, current_user, med.patient_profile_id, require_write=True)

    new_stock = round(max(0.0, med.current_stock + payload.quantity_added), 2)
    med.current_stock = new_stock
    if payload.quantity_added > 0:
        med.initial_quantity = max(med.initial_quantity, new_stock)

    db.add(
        StockTransaction(
            medicine_id=med.id,
            change_amount=payload.quantity_added,
            reason="manual_refill" if payload.quantity_added > 0 else "adjustment",
            balance_after=new_stock,
            recorded_by_user_id=current_user.id,
            notes=payload.notes or "Manual stock update",
        )
    )
    record_audit_log(
        db,
        current_user.id,
        "STOCK_UPDATED",
        "medicine",
        med.id,
        {"added": payload.quantity_added, "new_stock": new_stock},
    )
    db.commit()
    db.refresh(med)
    return _serialize_medicine(med)


@router.post("/medicines/{medicine_id}/schedules", response_model=DosageScheduleResponse)
def add_schedule(
    medicine_id: int,
    payload: DosageScheduleCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")
    verify_profile_access(db, current_user, med.patient_profile_id, require_write=True)

    sched = DosageSchedule(
        medicine_id=med.id,
        time_slot=payload.time_slot,
        scheduled_time=payload.scheduled_time,
        days_of_week_json=json.dumps(payload.days_of_week),
        repeat_interval_minutes=payload.repeat_interval_minutes,
        max_repeats=payload.max_repeats,
        is_active=payload.is_active,
    )
    db.add(sched)
    db.commit()
    db.refresh(sched)
    return _serialize_schedule(sched)


@router.delete("/medicines/{medicine_id}")
def delete_medicine(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")
    verify_profile_access(db, current_user, med.patient_profile_id, require_write=True)
    db.delete(med)
    record_audit_log(db, current_user.id, "MEDICINE_DELETED", "medicine", medicine_id)
    db.commit()
    return {"message": "Medicine deleted"}


@router.get("/prescriptions", response_model=list[PrescriptionResponse])
def list_prescriptions(
    patient_profile_id: int | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if patient_profile_id is not None:
        verify_profile_access(db, current_user, patient_profile_id)
        profile_ids = [patient_profile_id]
    else:
        profile_ids = get_accessible_profile_ids(db, current_user)

    if not profile_ids:
        return []
    items = (
        db.query(Prescription)
        .filter(Prescription.patient_profile_id.in_(profile_ids))
        .order_by(Prescription.created_at.desc())
        .all()
    )
    results = []
    for rx in items:
        try:
            extracted = json.loads(rx.extracted_json) if rx.extracted_json else None
        except Exception:
            extracted = None
        results.append(
            PrescriptionResponse(
                id=rx.id,
                patient_profile_id=rx.patient_profile_id,
                doctor_name=rx.doctor_name,
                clinic_name=rx.clinic_name,
                issued_date=rx.issued_date,
                expiry_date=rx.expiry_date,
                image_path=rx.image_path,
                raw_ocr_text=rx.raw_ocr_text,
                extracted_json=extracted,
                ocr_engine_used=rx.ocr_engine_used,
                notes=rx.notes,
                created_at=rx.created_at,
            )
        )
    return results


@router.post("/prescriptions", response_model=PrescriptionResponse, status_code=status.HTTP_201_CREATED)
def create_prescription(
    payload: PrescriptionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_profile_access(db, current_user, payload.patient_profile_id, require_write=True)
    rx = Prescription(
        patient_profile_id=payload.patient_profile_id,
        uploaded_by_user_id=current_user.id,
        doctor_name=payload.doctor_name,
        clinic_name=payload.clinic_name,
        issued_date=payload.issued_date,
        expiry_date=payload.expiry_date,
        notes=payload.notes,
    )
    db.add(rx)
    db.commit()
    db.refresh(rx)
    return PrescriptionResponse(
        id=rx.id,
        patient_profile_id=rx.patient_profile_id,
        doctor_name=rx.doctor_name,
        clinic_name=rx.clinic_name,
        issued_date=rx.issued_date,
        expiry_date=rx.expiry_date,
        image_path=rx.image_path,
        raw_ocr_text=rx.raw_ocr_text,
        extracted_json=None,
        ocr_engine_used=rx.ocr_engine_used,
        notes=rx.notes,
        created_at=rx.created_at,
    )
