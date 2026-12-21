from datetime import date, datetime, timedelta, timezone
import json
from urllib.parse import quote
from sqlalchemy.orm import Session

from app.models import DosageSchedule, Medicine, PatientProfile, ReminderLog
from app.services.refill_engine_service import compute_medicine_refill_prediction

ICS_DAY_MAP = {
    "mon": "MO",
    "tue": "TU",
    "wed": "WE",
    "thu": "TH",
    "fri": "FR",
    "sat": "SA",
    "sun": "SU",
}
WEEKDAY_CODES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def _build_google_calendar_url(
    title: str,
    start_dt: datetime,
    end_dt: datetime,
    details: str,
    recur: str | None = None,
) -> str:
    fmt = "%Y%m%dT%H%M%S"
    dates = f"{start_dt.strftime(fmt)}/{end_dt.strftime(fmt)}"
    url = (
        "https://calendar.google.com/calendar/render?action=TEMPLATE"
        f"&text={quote(title)}"
        f"&dates={dates}"
        f"&details={quote(details)}"
    )
    if recur:
        url += f"&recur={quote(recur)}"
    return url


def _build_google_all_day_url(title: str, target_date: date, details: str) -> str:
    start_s = target_date.strftime("%Y%m%d")
    end_s = (target_date + timedelta(days=1)).strftime("%Y%m%d")
    return (
        "https://calendar.google.com/calendar/render?action=TEMPLATE"
        f"&text={quote(title)}"
        f"&dates={start_s}/{end_s}"
        f"&details={quote(details)}"
    )


def get_calendar_events(
    db: Session,
    patient_profile_ids: list[int],
    start_date: date,
    end_date: date,
) -> list[dict]:
    if not patient_profile_ids or end_date < start_date:
        return []

    profiles = {
        p.id: p
        for p in db.query(PatientProfile).filter(PatientProfile.id.in_(patient_profile_ids)).all()
    }
    medicines = (
        db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(patient_profile_ids), Medicine.is_active.is_(True))
        .all()
    )

    # Index existing reminder logs by (schedule_id, YYYY-MM-DD)
    start_dt = datetime(start_date.year, start_date.month, start_date.day, 0, 0, 0, tzinfo=timezone.utc)
    end_dt = datetime(end_date.year, end_date.month, end_date.day, 23, 59, 59, tzinfo=timezone.utc)
    logs = (
        db.query(ReminderLog)
        .filter(
            ReminderLog.patient_profile_id.in_(patient_profile_ids),
            ReminderLog.scheduled_for >= start_dt,
            ReminderLog.scheduled_for <= end_dt,
        )
        .all()
    )
    log_map = {(l.schedule_id, l.scheduled_for.date().isoformat()): l for l in logs}

    events: list[dict] = []
    today = date.today()

    for med in medicines:
        prof = profiles.get(med.patient_profile_id)
        patient_name = prof.full_name if prof else "Patient"

        schedules = (
            db.query(DosageSchedule)
            .filter(DosageSchedule.medicine_id == med.id, DosageSchedule.is_active.is_(True))
            .all()
        )
        for sched in schedules:
            try:
                allowed_days = json.loads(sched.days_of_week_json or "[]")
            except Exception:
                allowed_days = WEEKDAY_CODES
            if not allowed_days:
                allowed_days = WEEKDAY_CODES
            ics_days = ",".join(ICS_DAY_MAP[d] for d in allowed_days if d in ICS_DAY_MAP) or "MO,TU,WE,TH,FR,SA,SU"

            try:
                hh, mm = [int(x) for x in sched.scheduled_time.split(":")[:2]]
            except Exception:
                hh, mm = 8, 0

            cur = start_date
            while cur <= end_date:
                if WEEKDAY_CODES[cur.weekday()] in allowed_days:
                    day_iso = cur.isoformat()
                    matched_log = log_map.get((sched.id, day_iso))
                    status = matched_log.status if matched_log else ("upcoming" if cur >= today else "scheduled")

                    ev_start = datetime(cur.year, cur.month, cur.day, hh, mm, 0)
                    ev_end = ev_start + timedelta(minutes=15)
                    title = f"Take {med.name} ({med.dosage})"
                    details = (
                        f"Patient: {patient_name}\n"
                        f"Dose: {med.quantity_per_dose} {med.form}(s) | Category: {med.disease_category}\n"
                        f"Slot: {sched.time_slot.title()} ({sched.scheduled_time})\n"
                        f"Instructions: {med.instructions or 'As directed'}"
                    )
                    events.append(
                        {
                            "id": f"dose-{sched.id}-{day_iso}",
                            "event_type": "dose",
                            "date": day_iso,
                            "time": sched.scheduled_time,
                            "time_slot": sched.time_slot,
                            "title": title,
                            "medicine_id": med.id,
                            "medicine_name": med.name,
                            "dosage": med.dosage,
                            "disease_category": med.disease_category,
                            "patient_profile_id": med.patient_profile_id,
                            "patient_name": patient_name,
                            "status": status,
                            "reminder_id": matched_log.id if matched_log else None,
                            "google_calendar_url": _build_google_calendar_url(
                                title,
                                ev_start,
                                ev_end,
                                details,
                                recur=f"RRULE:FREQ=WEEKLY;BYDAY={ics_days}",
                            ),
                        }
                    )
                cur += timedelta(days=1)

        # Add Refill Recommended Date & Depletion Date events if within range
        pred = compute_medicine_refill_prediction(db, med)
        refill_date = date.fromisoformat(pred["recommended_refill_date"])
        if start_date <= refill_date <= end_date:
            refill_title = f"Refill Due: {med.name} ({med.dosage})"
            refill_details = (
                f"Patient: {patient_name}\n"
                f"Remaining Stock: {pred['remaining_stock']} | Est. Depletion: {pred['estimated_depletion_date']}\n"
                f"Category: {med.disease_category} — Please arrange a refill."
            )
            events.append(
                {
                    "id": f"refill-{med.id}-{refill_date.isoformat()}",
                    "event_type": "refill",
                    "date": refill_date.isoformat(),
                    "time": "09:00",
                    "time_slot": "refill",
                    "title": refill_title,
                    "medicine_id": med.id,
                    "medicine_name": med.name,
                    "dosage": med.dosage,
                    "disease_category": med.disease_category,
                    "patient_profile_id": med.patient_profile_id,
                    "patient_name": patient_name,
                    "status": pred["risk_level"],
                    "days_remaining": pred["days_remaining"],
                    "google_calendar_url": _build_google_all_day_url(
                        refill_title, refill_date, refill_details
                    ),
                }
            )

    events.sort(key=lambda e: (e["date"], e["time"]))
    return events


def _ics_escape(text: str) -> str:
    return (
        text.replace("\\", "\\\\")
        .replace(";", "\\;")
        .replace(",", "\\,")
        .replace("\n", "\\n")
    )


def build_ics_feed(
    db: Session,
    patient_profile_ids: list[int],
    advance_minutes: int = 10,
) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//PillSync//Medication Reminder Calendar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:PillSync Medication & Refill Schedule",
    ]

    if not patient_profile_ids:
        lines.append("END:VCALENDAR")
        return "\r\n".join(lines) + "\r\n"

    profiles = {
        p.id: p
        for p in db.query(PatientProfile).filter(PatientProfile.id.in_(patient_profile_ids)).all()
    }
    medicines = (
        db.query(Medicine)
        .filter(Medicine.patient_profile_id.in_(patient_profile_ids), Medicine.is_active.is_(True))
        .all()
    )
    today = date.today()
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")

    for med in medicines:
        prof = profiles.get(med.patient_profile_id)
        patient_name = prof.full_name if prof else "Patient"
        schedules = (
            db.query(DosageSchedule)
            .filter(DosageSchedule.medicine_id == med.id, DosageSchedule.is_active.is_(True))
            .all()
        )
        for sched in schedules:
            try:
                allowed = json.loads(sched.days_of_week_json or "[]")
            except Exception:
                allowed = WEEKDAY_CODES
            byday = ",".join(ICS_DAY_MAP[d] for d in allowed if d in ICS_DAY_MAP) or "MO,TU,WE,TH,FR,SA,SU"
            try:
                hh, mm = [int(x) for x in sched.scheduled_time.split(":")[:2]]
            except Exception:
                hh, mm = 8, 0
            dt_start = datetime(today.year, today.month, today.day, hh, mm, 0)
            dt_end = dt_start + timedelta(minutes=15)
            desc = (
                f"Patient: {patient_name}\n"
                f"Dose: {med.quantity_per_dose} {med.form}(s)\n"
                f"Category: {med.disease_category}\n"
                f"Instructions: {med.instructions or 'Take as prescribed'}"
            )
            lines.extend(
                [
                    "BEGIN:VEVENT",
                    f"UID:pillsync-dose-{med.id}-{sched.id}@pillsync.health",
                    f"DTSTAMP:{stamp}",
                    f"DTSTART:{dt_start.strftime('%Y%m%dT%H%M%S')}",
                    f"DTEND:{dt_end.strftime('%Y%m%dT%H%M%S')}",
                    f"RRULE:FREQ=WEEKLY;BYDAY={byday}",
                    f"SUMMARY:{_ics_escape(f'PillSync: Take {med.name} ({med.dosage})')}",
                    f"DESCRIPTION:{_ics_escape(desc)}",
                    "BEGIN:VALARM",
                    f"TRIGGER:-PT{max(advance_minutes, 1)}M",
                    "ACTION:DISPLAY",
                    f"DESCRIPTION:{_ics_escape(f'Medicine Reminder: {med.name} {med.dosage}')}",
                    "END:VALARM",
                    "END:VEVENT",
                ]
            )

        pred = compute_medicine_refill_prediction(db, med)
        refill_date = date.fromisoformat(pred["recommended_refill_date"])
        refill_end = refill_date + timedelta(days=1)
        refill_desc = (
            f"Patient: {patient_name}\n"
            f"Remaining Stock: {pred['remaining_stock']} | Est. Depletion: {pred['estimated_depletion_date']}\n"
            f"Please arrange a refill for {med.name} ({med.dosage})."
        )
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:pillsync-refill-{med.id}@pillsync.health",
                f"DTSTAMP:{stamp}",
                f"DTSTART;VALUE=DATE:{refill_date.strftime('%Y%m%d')}",
                f"DTEND;VALUE=DATE:{refill_end.strftime('%Y%m%d')}",
                f"SUMMARY:{_ics_escape(f'PillSync Refill Due: {med.name} ({med.dosage})')}",
                f"DESCRIPTION:{_ics_escape(refill_desc)}",
                "BEGIN:VALARM",
                "TRIGGER:-P1D",
                "ACTION:DISPLAY",
                f"DESCRIPTION:{_ics_escape(f'Refill Alert: {med.name} ({med.dosage})')}",
                "END:VALARM",
                "END:VEVENT",
            ]
        )

    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"
