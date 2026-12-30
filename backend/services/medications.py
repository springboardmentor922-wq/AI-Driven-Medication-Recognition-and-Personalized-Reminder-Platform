from datetime import date, datetime, time, timedelta
from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.models import DoseRecord, Medicine
from backend.services.refills import refill_prediction


def medicine_payload(medicine: Medicine) -> dict:
    effective_status = "completed" if medicine.end_date < date.today() else medicine.status
    refill_status = "refill_needed" if medicine.current_stock <= medicine.low_stock_threshold else "in_stock"
    prediction = refill_prediction(medicine)
    return {
        "medicine_id": str(medicine.medicine_id),
        "name": medicine.name,
        "brand_name": medicine.brand_name,
        "generic_name": medicine.generic_name,
        "medicine_type": medicine.medicine_type,
        "strength": medicine.strength,
        "category": medicine.category,
        "image_available": bool(medicine.image_storage_name),
        "prescription_available": bool(medicine.prescription_storage_name),
        "dosage_amount": medicine.dosage_amount,
        "dosage_unit": medicine.dosage_unit,
        "units_per_dose": medicine.units_per_dose,
        "frequency": medicine.frequency,
        "duration_days": medicine.duration_days,
        "start_date": medicine.start_date.isoformat(),
        "end_date": medicine.end_date.isoformat(),
        "timing_slots": medicine.timing_slots,
        "food_instruction": medicine.food_instruction,
        "instructions": medicine.instructions,
        "notes": medicine.notes,
        "prescriber_name": medicine.prescriber_name,
        "prescriber_contact": medicine.prescriber_contact,
        "initial_quantity": medicine.initial_quantity,
        "current_stock": medicine.current_stock,
        "quantity_unit": medicine.quantity_unit,
        "low_stock_threshold": medicine.low_stock_threshold,
        "refill_status": refill_status,
        **prediction,
        "reminders_enabled": medicine.reminders_enabled,
        "notification_preference": medicine.notification_preference,
        "snooze_minutes": medicine.snooze_minutes,
        "status": effective_status,
        "created_at": medicine.created_at.isoformat() if medicine.created_at else None,
        "updated_at": medicine.updated_at.isoformat() if medicine.updated_at else None,
    }


def get_schedule_for_patients(database: Session, patient_ids: list[UUID], selected_day: date) -> list[dict]:
    if not patient_ids:
        return []

    medicines = database.query(Medicine).filter(
        Medicine.patient_id.in_(patient_ids),
        Medicine.archived_at.is_(None),
        Medicine.start_date <= selected_day,
        Medicine.end_date >= selected_day,
        Medicine.status == "active",
    ).all()
    medicine_ids = [medicine.medicine_id for medicine in medicines]
    records = database.query(DoseRecord).filter(
        DoseRecord.medicine_id.in_(medicine_ids),
        DoseRecord.scheduled_for >= datetime.combine(selected_day, time.min),
        DoseRecord.scheduled_for < datetime.combine(selected_day + timedelta(days=1), time.min),
    ).all() if medicine_ids else []
    by_slot = {
        (str(record.medicine_id), record.scheduled_for.strftime("%Y-%m-%dT%H:%M")): record
        for record in records
    }

    now = datetime.now()
    changed = False
    changed_keys = set()
    slots = []
    for medicine in medicines:
        for timing in medicine.timing_slots:
            scheduled_for = datetime.combine(selected_day, time.fromisoformat(timing["time"]))
            slot_key = (str(medicine.medicine_id), scheduled_for.strftime("%Y-%m-%dT%H:%M"))
            record = by_slot.get(slot_key)
            if scheduled_for < now and (record is None or record.status in {"upcoming", "snoozed"}):
                if record is None or record.snoozed_until is None or record.snoozed_until <= now:
                    if record is None:
                        record = DoseRecord(medicine_id=medicine.medicine_id, scheduled_for=scheduled_for, status="missed")
                        database.add(record)
                        by_slot[slot_key] = record
                    else:
                        record.status = "missed"
                    changed = True
                    changed_keys.add(slot_key)
            slot_status = record.status if record else ("missed" if scheduled_for < now else "upcoming")
            slots.append({
                "medicine_id": str(medicine.medicine_id),
                "patient_id": str(medicine.patient_id),
                "dose_id": str(record.dose_id) if record else None,
                "name": medicine.name,
                "brand_name": medicine.brand_name,
                "generic_name": medicine.generic_name,
                "medicine_type": medicine.medicine_type,
                "strength": medicine.strength,
                "category": medicine.category,
                "dosage_amount": medicine.dosage_amount,
                "dosage_unit": medicine.dosage_unit,
                "units_per_dose": medicine.units_per_dose,
                "quantity_unit": medicine.quantity_unit,
                "current_stock": medicine.current_stock,
                "low_stock_threshold": medicine.low_stock_threshold,
                "refill_status": "refill_needed" if medicine.current_stock <= medicine.low_stock_threshold else "in_stock",
                **refill_prediction(medicine),
                "food_instruction": medicine.food_instruction,
                "instructions": medicine.instructions,
                "period": timing["period"],
                "scheduled_for": scheduled_for.isoformat(timespec="minutes"),
                "status": slot_status,
                "taken_at": record.taken_at.isoformat(timespec="minutes") if record and record.taken_at else None,
                "reminders_enabled": medicine.reminders_enabled,
                "notification_preference": medicine.notification_preference,
                "snooze_minutes": medicine.snooze_minutes,
                "snoozed_until": record.snoozed_until.isoformat(timespec="minutes") if record and record.snoozed_until else None,
            })
    if changed:
        try:
            database.commit()
        except IntegrityError:
            database.rollback()
            refreshed_records = database.query(DoseRecord).filter(
                DoseRecord.medicine_id.in_(medicine_ids),
                DoseRecord.scheduled_for >= datetime.combine(selected_day, time.min),
                DoseRecord.scheduled_for < datetime.combine(selected_day + timedelta(days=1), time.min),
            ).all()
            by_slot.update({
                (str(record.medicine_id), record.scheduled_for.strftime("%Y-%m-%dT%H:%M")): record
                for record in refreshed_records
            })
            if not changed_keys.issubset(by_slot):
                raise
            for slot in slots:
                record = by_slot.get((slot["medicine_id"], slot["scheduled_for"]))
                if record is not None:
                    slot["dose_id"] = str(record.dose_id)
                    slot["status"] = record.status
                    slot["taken_at"] = record.taken_at.isoformat(timespec="minutes") if record.taken_at else None
                    slot["snoozed_until"] = record.snoozed_until.isoformat(timespec="minutes") if record.snoozed_until else None
    return sorted(slots, key=lambda slot: slot["scheduled_for"])


def get_schedule_for_day(database: Session, patient_id: UUID, selected_day: date) -> list[dict]:
    return get_schedule_for_patients(database, [patient_id], selected_day)


def summarize_medicine_adherence(slots: list[dict]) -> list[dict]:
    totals: dict[str, dict] = {}
    for slot in slots:
        medicine_id = slot["medicine_id"]
        summary = totals.setdefault(medicine_id, {
            "medicine_id": medicine_id,
            "medicine_name": slot["name"],
            "strength": slot["strength"],
            "dosage_amount": slot["dosage_amount"],
            "dosage_unit": slot.get("dosage_unit"),
            "scheduled": 0,
            "taken": 0,
            "missed": 0,
            "pending": 0,
        })
        summary["scheduled"] += 1
        summary["taken"] += slot["status"] == "taken"
        summary["missed"] += slot["status"] == "missed"
        summary["pending"] += slot["status"] in {"upcoming", "snoozed"}
    for summary in totals.values():
        due = summary["taken"] + summary["missed"]
        summary["total_due"] = due
        summary["adherence_percentage"] = (
            round(summary["taken"] / due * 100)
            if due
            else 0
        )
    return sorted(totals.values(), key=lambda summary: summary["medicine_name"].casefold())
