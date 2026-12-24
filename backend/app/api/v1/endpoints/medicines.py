from datetime import datetime, date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query, Response
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.api.deps import (
    get_current_user,
    get_family_member_header,
    resolve_family_member,
    apply_medicine_family_filter,
)
from backend.app.models.user import User
from backend.app.models.patient import PatientProfile
from backend.app.models.caregiver import CaregiverProfile, CaregiverAssignment
from backend.app.models.medicine import Medicine, MedicineSchedule, DoseLog
from backend.app.schemas.medicine import (
    MedicineCreate,
    MedicineUpdate,
    MedicineResponse,
    MedicineRefill,
    ScheduleCreateRequest,
    ScheduleUpdateRequest,
    ScheduleDetailResponse,
    DoseActionRequest,
    TodayTimelineItem,
    TodaySummaryResponse,
    DueReminderItem,
    MedicationHistoryItem,
    MedicationHistorySummary,
)

router = APIRouter()


def _get_time_period(time_str: str) -> str:
    """Classify 24h time into Morning (06:00-11:59), Afternoon (12:00-16:59), Evening (17:00-20:59), Night (21:00-05:59)."""
    try:
        hour = int(time_str.split(":")[0])
        if 6 <= hour < 12:
            return "Morning"
        elif 12 <= hour < 17:
            return "Afternoon"
        elif 17 <= hour < 21:
            return "Evening"
        else:
            return "Night"
    except Exception:
        return "Morning"


def _verify_target_patient_access(target_patient_id: Optional[int], current_user: User, db: Session) -> int:
    """Resolve target patient user_id ensuring caregiver/admin authorization."""
    if target_patient_id is None or target_patient_id == current_user.id:
        return current_user.id

    role = current_user.role.name.upper()
    if role == "ADMIN":
        return target_patient_id

    if role == "CAREGIVER":
        caregiver_profile = db.query(CaregiverProfile).filter(CaregiverProfile.user_id == current_user.id).first()
        if not caregiver_profile:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Caregiver profile not found")

        prof_by_uid = db.query(PatientProfile).filter(PatientProfile.user_id == target_patient_id).first()
        candidate_profile_ids = [target_patient_id]
        if prof_by_uid and prof_by_uid.id not in candidate_profile_ids:
            candidate_profile_ids.append(prof_by_uid.id)

        assignment = (
            db.query(CaregiverAssignment)
            .filter(
                CaregiverAssignment.caregiver_id == caregiver_profile.id,
                CaregiverAssignment.patient_id.in_(candidate_profile_ids),
            )
            .first()
        )
        if not assignment:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access medications for this patient",
            )
        if prof_by_uid:
            return prof_by_uid.user_id
        if assignment.patient:
            return assignment.patient.user_id
        return target_patient_id

    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


# ==============================================================================
# 1. MEDICINES (Collection endpoints)
# ==============================================================================

@router.get("", response_model=List[MedicineResponse])
def get_medicines(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    disease: Optional[str] = Query(None, description="Filter by disease category or condition"),
    search: Optional[str] = Query(None, description="Search medicines by name"),
    status_filter: Optional[str] = Query("active", description="Filter by status: active, discontinued, or all"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve medications for patient with name search, condition, and active/discontinued filters."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)

    query = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id),
        member,
    )

    if status_filter == "active":
        query = query.filter(Medicine.is_active == True)
    elif status_filter == "discontinued":
        query = query.filter(Medicine.is_active == False)

    if search and search.strip():
        query = query.filter(Medicine.name.ilike(f"%{search.strip()}%"))

    if disease and disease.lower() != "all":
        disease_clean = disease.strip()
        query = query.filter(
            (Medicine.disease_category.ilike(f"%{disease_clean}%"))
            | (Medicine.health_condition.ilike(f"%{disease_clean}%"))
        )

    meds = query.order_by(Medicine.name.asc()).all()

    results = []
    for med in meds:
        med_dict = MedicineResponse.from_orm(med)
        med_dict.is_low_stock = med.current_stock <= med.low_stock_threshold
        results.append(med_dict)
    return results


@router.post("", response_model=MedicineResponse, status_code=status.HTTP_201_CREATED)
def create_medicine(
    payload: MedicineCreate,
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add a new medication and configure initial scheduled dose times."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    req_fid = payload.family_member_id if payload.family_member_id is not None else (
        family_member_id if family_member_id is not None else header_family_id
    )
    _, effective_fid = resolve_family_member(target_user_id, req_fid, db)

    new_med = Medicine(
        user_id=target_user_id,
        family_member_id=effective_fid,
        name=payload.name.strip(),
        dosage=payload.dosage.strip(),
        form=payload.form,
        disease_category=payload.disease_category.strip(),
        health_condition=payload.health_condition.strip() if payload.health_condition else None,
        frequency=payload.frequency,
        meal_relation=payload.meal_relation,
        current_stock=payload.current_stock,
        low_stock_threshold=payload.low_stock_threshold,
        start_date=payload.start_date,
        end_date=payload.end_date,
        instructions=payload.instructions,
        is_active=True,
    )
    db.add(new_med)
    db.flush()

    times = payload.schedule_times or ["08:00"]
    for t in times:
        t_clean = t.strip()
        period = _get_time_period(t_clean)
        label = f"{period} Dose"
        sched = MedicineSchedule(
            medicine_id=new_med.id,
            time_str=t_clean,
            label=label,
            dosage=payload.dosage.strip(),
            frequency=payload.frequency,
            start_date=payload.start_date,
            end_date=payload.end_date,
            repeat_days="Daily",
            is_active=True,
        )
        db.add(sched)

    db.commit()
    db.refresh(new_med)

    res = MedicineResponse.from_orm(new_med)
    res.is_low_stock = new_med.current_stock <= new_med.low_stock_threshold
    return res


# ==============================================================================
# 2. DOSAGE SCHEDULING MODULE (Static sub-routes)
# ==============================================================================

@router.get("/schedules/all", response_model=List[ScheduleDetailResponse])
def get_all_schedules(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    period: Optional[str] = Query(None, description="Filter by period: Morning, Afternoon, Evening, Night"),
    is_active_only: bool = Query(True, description="Only return active schedules"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve all dosage schedules for a patient with medicine info and time period categorization."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)

    med_query = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id),
        member,
    )
    if is_active_only:
        med_query = med_query.filter(Medicine.is_active == True)
    meds = med_query.all()
    med_map = {m.id: m for m in meds}

    med_ids = list(med_map.keys())
    if not med_ids:
        return []

    sched_query = db.query(MedicineSchedule).filter(MedicineSchedule.medicine_id.in_(med_ids))
    if is_active_only:
        sched_query = sched_query.filter(MedicineSchedule.is_active == True)

    schedules = sched_query.order_by(MedicineSchedule.time_str.asc()).all()

    results: List[ScheduleDetailResponse] = []
    for s in schedules:
        m = med_map.get(s.medicine_id)
        if not m:
            continue
        p = _get_time_period(s.time_str)
        if period and period.lower() != "all" and p.lower() != period.lower():
            continue

        results.append(
            ScheduleDetailResponse(
                id=s.id,
                medicine_id=s.medicine_id,
                time_str=s.time_str,
                label=s.label or f"{p} Dose",
                dosage=s.dosage or m.dosage,
                frequency=s.frequency or m.frequency,
                start_date=s.start_date or m.start_date,
                end_date=s.end_date or m.end_date,
                repeat_days=s.repeat_days or "Daily",
                is_active=s.is_active,
                medicine_name=m.name,
                form=m.form,
                health_condition=m.health_condition,
                time_period=p,
            )
        )
    return results


@router.get("/schedules/export/ical", summary="Export all medication schedules as an iCalendar (.ics) file for Google Calendar")
def export_schedules_ical(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generates an RFC 5545 compliant iCalendar (.ics) feed importable into Google Calendar, Apple Calendar, and Outlook."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)
    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id, Medicine.is_active == True),
        member,
    ).all()
    med_map = {m.id: m for m in meds}
    if not med_map:
        return Response(content="BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//PillSync//EN\r\nEND:VCALENDAR", media_type="text/calendar")

    schedules = db.query(MedicineSchedule).filter(
        MedicineSchedule.medicine_id.in_(list(med_map.keys())),
        MedicineSchedule.is_active == True
    ).all()

    now_utc = datetime.utcnow().strftime("%Y%m%dT%H%M%SZ")
    today = date.today()

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//PillSync Healthcare//Medication Reminder System//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "X-WR-CALNAME:PillSync Medication Schedules",
        "X-WR-TIMEZONE:UTC",
    ]

    for s in schedules:
        m = med_map.get(s.medicine_id)
        if not m:
            continue
        try:
            h, minute = map(int, s.time_str.split(":"))
        except Exception:
            h, minute = 8, 0

        dt_start = datetime(today.year, today.month, today.day, h, minute).strftime("%Y%m%dT%H%M%SZ")
        dt_end = (datetime(today.year, today.month, today.day, h, minute) + timedelta(minutes=15)).strftime("%Y%m%dT%H%M%SZ")
        rrule = "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" if s.repeat_days == "Weekdays" else "RRULE:FREQ=DAILY"

        lines.extend([
            "BEGIN:VEVENT",
            f"UID:pillsync-sched-{s.id}-{now_utc}@pillsync.health",
            f"DTSTAMP:{now_utc}",
            f"DTSTART:{dt_start}",
            f"DTEND:{dt_end}",
            rrule,
            f"SUMMARY:💊 PillSync: {m.name} ({s.dosage or m.dosage})",
            f"DESCRIPTION:PillSync Medication Reminder\\nMedicine: {m.name}\\nDosage: {s.dosage or m.dosage}\\nInstructions: {m.instructions or 'Take as prescribed.'}\\nMeal Relation: {m.meal_relation or 'As prescribed'}",
            "STATUS:CONFIRMED",
            "BEGIN:VALARM",
            "TRIGGER:-PT10M",
            "ACTION:DISPLAY",
            f"DESCRIPTION:PillSync: Time for {m.name}",
            "END:VALARM",
            "END:VEVENT",
        ])

    lines.append("END:VCALENDAR")
    ical_content = "\r\n".join(lines)

    return Response(
        content=ical_content,
        media_type="text/calendar",
        headers={"Content-Disposition": 'attachment; filename="pillsync_medications.ics"'}
    )


@router.get("/schedules/{schedule_id}/google-calendar-url", summary="Get Google Calendar web event URL for a schedule")
def get_schedule_google_calendar_url(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns a direct Google Calendar template URL for adding the recurring reminder with 1 click."""
    sched = db.query(MedicineSchedule).filter(MedicineSchedule.id == schedule_id).first()
    if not sched:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found")

    med = db.query(Medicine).filter(Medicine.id == sched.medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    import urllib.parse
    title = urllib.parse.quote(f"💊 PillSync: {med.name} ({sched.dosage or med.dosage})")
    details = urllib.parse.quote(
        f"PillSync Medication Reminder\nMedicine: {med.name}\nDosage: {sched.dosage or med.dosage}\nTime: {sched.time_str}\nInstructions: {med.instructions or 'Take as directed.'}\nMeal: {med.meal_relation or 'As prescribed'}\n\nLog dose on PillSync: http://127.0.0.1:5173/patient"
    )

    today = date.today()
    try:
        h, m = map(int, sched.time_str.split(":"))
    except Exception:
        h, m = 8, 0

    start_dt = datetime(today.year, today.month, today.day, h, m)
    end_dt = start_dt + timedelta(minutes=15)
    dates_str = f"{start_dt.strftime('%Y%m%dT%H%M%SZ')}/{end_dt.strftime('%Y%m%dT%H%M%SZ')}"
    recur = "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR" if sched.repeat_days == "Weekdays" else "RRULE:FREQ=DAILY"

    gcal_url = f"https://calendar.google.com/calendar/render?action=TEMPLATE&text={title}&details={details}&dates={dates_str}&recur={recur}"
    return {"google_calendar_url": gcal_url, "medicine_name": med.name, "time_str": sched.time_str}


@router.post("/schedules", response_model=ScheduleDetailResponse, status_code=status.HTTP_201_CREATED)
def create_schedule(
    payload: ScheduleCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new dosage schedule for a medicine."""
    med = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    time_clean = payload.time_str.strip()
    period = _get_time_period(time_clean)
    label = payload.label or f"{period} Dose"

    sched = MedicineSchedule(
        medicine_id=med.id,
        time_str=time_clean,
        label=label,
        dosage=payload.dosage or med.dosage,
        frequency=payload.frequency or "Daily",
        start_date=payload.start_date or med.start_date,
        end_date=payload.end_date or med.end_date,
        repeat_days=payload.repeat_days or "Daily",
        is_active=True,
    )
    db.add(sched)
    db.commit()
    db.refresh(sched)

    return ScheduleDetailResponse(
        id=sched.id,
        medicine_id=sched.medicine_id,
        time_str=sched.time_str,
        label=sched.label,
        dosage=sched.dosage,
        frequency=sched.frequency,
        start_date=sched.start_date,
        end_date=sched.end_date,
        repeat_days=sched.repeat_days,
        is_active=sched.is_active,
        medicine_name=med.name,
        form=med.form,
        health_condition=med.health_condition,
        time_period=period,
    )


@router.put("/schedules/{schedule_id}", response_model=ScheduleDetailResponse)
def update_schedule(
    schedule_id: int,
    payload: ScheduleUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update or toggle active status of a dosage schedule."""
    sched = db.query(MedicineSchedule).filter(MedicineSchedule.id == schedule_id).first()
    if not sched:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found")

    med = db.query(Medicine).filter(Medicine.id == sched.medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    update_data = payload.dict(exclude_unset=True)
    for field, val in update_data.items():
        if val is not None:
            setattr(sched, field, val)

    if payload.time_str and not payload.label:
        sched.label = f"{_get_time_period(payload.time_str)} Dose"

    db.commit()
    db.refresh(sched)

    period = _get_time_period(sched.time_str)
    return ScheduleDetailResponse(
        id=sched.id,
        medicine_id=sched.medicine_id,
        time_str=sched.time_str,
        label=sched.label,
        dosage=sched.dosage,
        frequency=sched.frequency,
        start_date=sched.start_date,
        end_date=sched.end_date,
        repeat_days=sched.repeat_days,
        is_active=sched.is_active,
        medicine_name=med.name,
        form=med.form,
        health_condition=med.health_condition,
        time_period=period,
    )


@router.delete("/schedules/{schedule_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_schedule(
    schedule_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a dosage schedule."""
    sched = db.query(MedicineSchedule).filter(MedicineSchedule.id == schedule_id).first()
    if not sched:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule not found")

    med = db.query(Medicine).filter(Medicine.id == sched.medicine_id).first()
    if med:
        _verify_target_patient_access(med.user_id, current_user, db)

    db.delete(sched)
    db.commit()
    return None


# ==============================================================================
# 3. SMART MEDICINE REMINDERS & TIMELINE (Static sub-routes)
# ==============================================================================

@router.get("/reminders/due", response_model=List[DueReminderItem])
def get_due_reminders(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Check for currently due reminders based on scheduled times, snooze status, and dose logs.
    Avoids duplicate reminders for doses already taken or recorded as missed.
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)
    now_dt = datetime.utcnow()
    today_str = date.today().isoformat()
    now_hm = datetime.now().strftime("%H:%M")

    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id, Medicine.is_active == True),
        member,
    ).all()
    logs = db.query(DoseLog).filter(DoseLog.user_id == target_user_id, DoseLog.log_date == today_str).all()
    log_map = {(log.medicine_id, log.scheduled_time): log for log in logs}

    due_list: List[DueReminderItem] = []

    for med in meds:
        active_schedules = [s for s in med.schedules if s.is_active]
        for sched in active_schedules:
            key = (med.id, sched.time_str)
            existing_log = log_map.get(key)

            if existing_log and existing_log.action.upper() in {"TAKEN", "MISSED"}:
                continue

            is_snoozed = False
            snooze_count = 0
            if existing_log and existing_log.action.upper() == "SNOOZED":
                is_snoozed = True
                snooze_count = existing_log.snooze_count or 1
                if existing_log.snooze_until and existing_log.snooze_until > now_dt:
                    continue

            if sched.time_str <= now_hm or is_snoozed:
                due_list.append(
                    DueReminderItem(
                        medicine_id=med.id,
                        medicine_name=med.name,
                        dosage=sched.dosage or med.dosage,
                        form=med.form,
                        health_condition=med.health_condition,
                        schedule_id=sched.id,
                        scheduled_time=sched.time_str,
                        time_period=_get_time_period(sched.time_str),
                        instructions=med.instructions,
                        current_stock=med.current_stock,
                        is_snoozed=is_snoozed,
                        snooze_count=snooze_count,
                        due_time_str=now_hm,
                    )
                )

    return due_list


@router.get("/timeline/today", response_model=TodaySummaryResponse)
def get_today_timeline(
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get live chronological schedule for today with real-time status and adherence metrics."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)

    today_str = date.today().isoformat()
    now_time = datetime.now()
    now_hm = now_time.strftime("%H:%M")

    meds = apply_medicine_family_filter(
        db.query(Medicine).filter(Medicine.user_id == target_user_id, Medicine.is_active == True),
        member,
    ).all()
    logs = db.query(DoseLog).filter(DoseLog.user_id == target_user_id, DoseLog.log_date == today_str).all()
    log_map = {(log.medicine_id, log.scheduled_time): log for log in logs}

    timeline_items: List[TodayTimelineItem] = []
    taken_count = 0
    missed_count = 0
    snoozed_count = 0
    total_scheduled = 0

    for med in meds:
        schedules = [s for s in med.schedules if s.is_active]
        if not schedules:
            schedules = [
                MedicineSchedule(
                    medicine_id=med.id,
                    time_str="08:00",
                    label="Morning Dose",
                    dosage=med.dosage,
                    frequency=med.frequency,
                    repeat_days="Daily",
                    is_active=True,
                )
            ]

        for sched in schedules:
            total_scheduled += 1
            key = (med.id, sched.time_str)
            existing_log = log_map.get(key)

            snooze_until_val = None
            snooze_cnt_val = 0

            if existing_log:
                status_val = existing_log.action.upper()
                taken_at_val = existing_log.taken_at
                snooze_until_val = existing_log.snooze_until
                snooze_cnt_val = existing_log.snooze_count or 0

                if status_val == "TAKEN":
                    taken_count += 1
                elif status_val == "MISSED":
                    missed_count += 1
                elif status_val == "SNOOZED":
                    snoozed_count += 1
            else:
                taken_at_val = None
                if sched.time_str <= now_hm:
                    status_val = "DUE_NOW"
                else:
                    status_val = "PENDING"

            timeline_items.append(
                TodayTimelineItem(
                    timeline_id=f"{med.id}-{sched.time_str}",
                    medicine_id=med.id,
                    medicine_name=med.name,
                    dosage=sched.dosage or med.dosage,
                    form=med.form,
                    disease_category=med.disease_category,
                    health_condition=med.health_condition,
                    meal_relation=med.meal_relation,
                    instructions=med.instructions,
                    schedule_id=sched.id,
                    scheduled_time=sched.time_str,
                    time_period=_get_time_period(sched.time_str),
                    current_stock=med.current_stock,
                    is_low_stock=med.current_stock <= med.low_stock_threshold,
                    status=status_val,
                    taken_at=taken_at_val,
                    snooze_until=snooze_until_val,
                    snooze_count=snooze_cnt_val,
                )
            )

    timeline_items.sort(key=lambda x: x.scheduled_time)

    pending_count = max(0, total_scheduled - taken_count - missed_count)
    adherence = round((taken_count / total_scheduled * 100), 1) if total_scheduled > 0 else 100.0
    low_stock_count = sum(1 for m in meds if m.current_stock <= m.low_stock_threshold)

    return TodaySummaryResponse(
        total_medicines=len(meds),
        today_scheduled_doses=total_scheduled,
        taken_doses=taken_count,
        missed_doses=missed_count,
        snoozed_doses=snoozed_count,
        pending_doses=pending_count,
        adherence_percentage=adherence,
        low_stock_count=low_stock_count,
        timeline=timeline_items,
    )


@router.post("/doses/action", response_model=TodaySummaryResponse)
def record_dose_action(
    payload: DoseActionRequest,
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    3-Action Interactive Dose Logging:
    - TAKEN: records actual response time and auto-decrements current stock.
    - MISSED: records missed dose without stock decrement.
    - SNOOZED: postpones reminder by N minutes (default 15m), increments snooze count.
    """
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)

    med = db.query(Medicine).filter(Medicine.id == payload.medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    today_str = date.today().isoformat()
    action_upper = payload.action.upper()
    now_dt = datetime.utcnow()

    existing_log = (
        db.query(DoseLog)
        .filter(
            DoseLog.user_id == target_user_id,
            DoseLog.medicine_id == med.id,
            DoseLog.scheduled_time == payload.scheduled_time,
            DoseLog.log_date == today_str,
        )
        .first()
    )

    prev_action = existing_log.action.upper() if existing_log else None

    if existing_log:
        existing_log.action = action_upper
        existing_log.taken_at = now_dt
        if payload.notes:
            existing_log.notes = payload.notes
        if action_upper == "SNOOZED":
            snooze_mins = payload.snooze_minutes or 15
            existing_log.snooze_until = now_dt + timedelta(minutes=snooze_mins)
            existing_log.snooze_count = (existing_log.snooze_count or 0) + 1
        elif action_upper == "TAKEN":
            existing_log.snooze_until = None
    else:
        snooze_until_val = None
        snooze_cnt = 0
        if action_upper == "SNOOZED":
            snooze_mins = payload.snooze_minutes or 15
            snooze_until_val = now_dt + timedelta(minutes=snooze_mins)
            snooze_cnt = 1

        new_log = DoseLog(
            user_id=target_user_id,
            medicine_id=med.id,
            schedule_id=payload.schedule_id,
            scheduled_time=payload.scheduled_time,
            log_date=today_str,
            action=action_upper,
            taken_at=now_dt,
            snooze_until=snooze_until_val,
            snooze_count=snooze_cnt,
            notes=payload.notes,
        )
        db.add(new_log)

    if action_upper == "TAKEN" and prev_action != "TAKEN":
        if med.current_stock > 0:
            med.current_stock -= 1
            med.updated_at = now_dt
    elif prev_action == "TAKEN" and action_upper != "TAKEN":
        med.current_stock += 1
        med.updated_at = now_dt

    db.commit()

    return get_today_timeline(
        patient_id=target_user_id,
        family_member_id=family_member_id,
        header_family_id=header_family_id,
        current_user=current_user,
        db=db,
    )


# ==============================================================================
# 4. MEDICATION HISTORY TRACKING (Static sub-route)
# ==============================================================================

@router.get("/history", response_model=MedicationHistorySummary)
def get_medication_history(
    interval: str = Query("daily", description="Interval filter: daily, weekly, or monthly"),
    action_filter: Optional[str] = Query(None, description="Filter by action: TAKEN, MISSED, SNOOZED, or all"),
    patient_id: Optional[int] = Query(None, description="Optional target patient ID for caregivers/admins"),
    family_member_id: Optional[int] = Query(None, description="Optional family member profile ID"),
    header_family_id: Optional[int] = Depends(get_family_member_header),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve dose activity history with Daily, Weekly, and Monthly filters and adherence metrics."""
    target_user_id = _verify_target_patient_access(patient_id, current_user, db)
    member, _ = resolve_family_member(target_user_id, family_member_id if family_member_id is not None else header_family_id, db)
    today = date.today()

    interval_lower = interval.lower().strip()
    if interval_lower == "weekly":
        start_d = today - timedelta(days=6)
    elif interval_lower == "monthly":
        start_d = today - timedelta(days=29)
    else:  # daily
        start_d = today

    start_date_str = start_d.isoformat()
    end_date_str = today.isoformat()

    query = apply_medicine_family_filter(
        db.query(DoseLog, Medicine)
        .join(Medicine, DoseLog.medicine_id == Medicine.id)
        .filter(
            DoseLog.user_id == target_user_id,
            DoseLog.log_date >= start_date_str,
            DoseLog.log_date <= end_date_str,
        ),
        member,
    )

    if action_filter and action_filter.upper() != "ALL":
        query = query.filter(DoseLog.action == action_filter.upper())

    records = query.order_by(DoseLog.log_date.desc(), DoseLog.taken_at.desc()).all()

    items: List[MedicationHistoryItem] = []
    taken_cnt = 0
    missed_cnt = 0
    snoozed_cnt = 0

    for dose_log, med in records:
        act = dose_log.action.upper()
        if act == "TAKEN":
            taken_cnt += 1
        elif act == "MISSED":
            missed_cnt += 1
        elif act == "SNOOZED":
            snoozed_cnt += 1

        items.append(
            MedicationHistoryItem(
                id=dose_log.id,
                medicine_id=med.id,
                medicine_name=med.name,
                dosage=med.dosage,
                form=med.form,
                health_condition=med.health_condition,
                schedule_id=dose_log.schedule_id,
                scheduled_time=dose_log.scheduled_time,
                action=act,
                log_date=dose_log.log_date,
                taken_at=dose_log.taken_at,
                snooze_until=dose_log.snooze_until,
                snooze_count=dose_log.snooze_count or 0,
                notes=dose_log.notes,
            )
        )

    total_doses = len(items)
    adherence = round((taken_cnt / total_doses * 100), 1) if total_doses > 0 else 100.0

    return MedicationHistorySummary(
        interval=interval_lower,
        start_date=start_date_str,
        end_date=end_date_str,
        total_doses=total_doses,
        taken_doses=taken_cnt,
        missed_doses=missed_cnt,
        snoozed_doses=snoozed_cnt,
        adherence_percentage=adherence,
        items=items,
    )


# ==============================================================================
# 5. INDIVIDUAL MEDICINE OPERATIONS (Parameterized /{medicine_id} at bottom)
# ==============================================================================

@router.get("/{medicine_id}", response_model=MedicineResponse)
def get_medicine_detail(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get single medication details."""
    med = db.query(Medicine).filter(Medicine.id == medicine_id, Medicine.is_active == True).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    res = MedicineResponse.from_orm(med)
    res.is_low_stock = med.current_stock <= med.low_stock_threshold
    return res


@router.put("/{medicine_id}", response_model=MedicineResponse)
def update_medicine(
    medicine_id: int,
    payload: MedicineUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update medication details, stock count, dates, condition, or status."""
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    update_data = payload.dict(exclude_unset=True)
    schedule_times = update_data.pop("schedule_times", None)

    for field, value in update_data.items():
        if value is not None:
            setattr(med, field, value)

    if schedule_times is not None:
        db.query(MedicineSchedule).filter(MedicineSchedule.medicine_id == med.id).delete()
        for t in schedule_times:
            t_clean = t.strip()
            sched = MedicineSchedule(
                medicine_id=med.id,
                time_str=t_clean,
                label=f"{_get_time_period(t_clean)} Dose",
                dosage=med.dosage,
                frequency=med.frequency,
                start_date=med.start_date,
                end_date=med.end_date,
                repeat_days="Daily",
                is_active=True,
            )
            db.add(sched)

    med.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(med)

    res = MedicineResponse.from_orm(med)
    res.is_low_stock = med.current_stock <= med.low_stock_threshold
    return res


@router.delete("/{medicine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_medicine(
    medicine_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Discontinue / remove a medication from active inventory."""
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    med.is_active = False
    med.updated_at = datetime.utcnow()
    db.commit()
    return None


@router.post("/{medicine_id}/refill", response_model=MedicineResponse)
def refill_medicine(
    medicine_id: int,
    payload: MedicineRefill,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Quick refill stock for a medication."""
    med = db.query(Medicine).filter(Medicine.id == medicine_id).first()
    if not med:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Medicine not found")

    _verify_target_patient_access(med.user_id, current_user, db)

    med.current_stock += payload.quantity
    med.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(med)

    res = MedicineResponse.from_orm(med)
    res.is_low_stock = med.current_stock <= med.low_stock_threshold
    return res
