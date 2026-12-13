import logging
from datetime import datetime, timezone

from sqlalchemy import or_, text
from sqlalchemy.dialects.postgresql import insert as pg_insert

from app.core.config import settings
from app.models import (
    Medication,
    MedicationRefillAlert,
    MedicationRefillAlertDelivery,
    User,
)
from app.models.profile import (
    CaregiverPatientAssignment,
    CaregiverProfile,
    PatientProfile,
)
from app.services.notification_dispatcher import _send_to_user


LOW_STOCK_THRESHOLD = 5

logger = logging.getLogger("pillsync.refill_alert_service")


def _get_current_recipients(db, patient_id):
    """
    Return active patient and currently assigned active caregivers.

    Recipient IDs are resolved from current assignments on every pass.
    """
    recipients = {}

    patient = (
        db.query(User)
        .filter(
            User.id == patient_id,
            User.role == "patient",
            User.is_active.is_(True),
        )
        .first()
    )

    if patient is not None:
        recipients[patient.id] = "patient"

    caregivers = (
        db.query(User.id)
        .join(
            CaregiverProfile,
            CaregiverProfile.user_id == User.id,
        )
        .join(
            CaregiverPatientAssignment,
            CaregiverPatientAssignment.caregiver_profile_id
            == CaregiverProfile.id,
        )
        .join(
            PatientProfile,
            PatientProfile.id
            == CaregiverPatientAssignment.patient_profile_id,
        )
        .filter(
            PatientProfile.user_id == patient_id,
            User.role == "caregiver",
            User.is_active.is_(True),
        )
        .distinct()
        .all()
    )

    for row in caregivers:
        recipients[row[0]] = "caregiver"

    return recipients


def _resolve_recovered_alerts(db, now_utc):
    """
    Resolve active alerts when stock is no longer low,
    is unknown, or the medication is inactive.
    """
    recovered_alerts = (
        db.query(MedicationRefillAlert)
        .join(
            Medication,
            Medication.id == MedicationRefillAlert.medication_id,
        )
        .filter(
            MedicationRefillAlert.status == "active",
            or_(
                Medication.is_active.is_(False),
                Medication.quantity.is_(None),
                Medication.quantity > LOW_STOCK_THRESHOLD,
            ),
        )
        .with_for_update(skip_locked=True)
        .all()
    )

    for alert in recovered_alerts:
        alert.status = "resolved"
        alert.resolved_at = now_utc
        alert.updated_at = now_utc

    return len(recovered_alerts)


def _create_active_alerts(db, medications):
    """
    Create one active alert per medication low-stock episode.

    The partial unique index protects against duplicate active alerts.
    """
    created = 0

    for medication in medications:
        if medication.quantity is None:
            continue

        if medication.quantity > LOW_STOCK_THRESHOLD:
            continue

        statement = (
            pg_insert(MedicationRefillAlert)
            .values(
                medication_id=medication.id,
                patient_id=medication.patient_id,
                status="active",
                threshold=LOW_STOCK_THRESHOLD,
                quantity_at_alert=medication.quantity,
            )
            .on_conflict_do_nothing(
                index_elements=[
                    MedicationRefillAlert.medication_id
                ],
                index_where=text("status = 'active'"),
            )
            .returning(MedicationRefillAlert.id)
        )

        result = db.execute(statement)

        if result.scalar_one_or_none() is not None:
            created += 1

    return created


def _create_missing_deliveries(db, active_alerts):
    """Create pending delivery records for current recipients."""
    rows = []

    for alert in active_alerts:
        recipients = _get_current_recipients(
            db,
            alert.patient_id,
        )

        for recipient_id, recipient_role in recipients.items():
            rows.append(
                {
                    "alert_id": alert.id,
                    "recipient_user_id": recipient_id,
                    "recipient_role": recipient_role,
                    "status": "pending",
                    "attempt_count": 0,
                }
            )

    if not rows:
        return 0

    statement = (
        pg_insert(MedicationRefillAlertDelivery)
        .values(rows)
        .on_conflict_do_nothing(
            constraint="uq_refill_alert_recipient"
        )
        .returning(MedicationRefillAlertDelivery.id)
    )

    result = db.execute(statement)
    return len(result.scalars().all())


def _delivery_message(alert, medication, recipient_role):
    quantity = medication.quantity

    if recipient_role == "caregiver":
        body = (
            f"{medication.name} for your assigned patient "
            f"has only {quantity} units remaining. "
            "Please arrange a refill."
        )
    else:
        body = (
            f"You have only {quantity} units of "
            f"{medication.name} remaining. "
            "Please arrange a refill."
        )

    return (
        "Low Medication Stock",
        body,
        {
            "type": "low_medication_stock",
            "alert_id": str(alert.id),
            "medication_id": str(medication.id),
            "patient_id": str(alert.patient_id),
            "quantity": str(quantity),
        },
    )


def process_refill_stock_alerts(
    db,
    dry_run=False,
    now_utc=None,
):
    """
    Detect low stock, resolve recovered alerts, and dispatch notifications.

    Dry-run mode performs read-only calculations and never sends pushes.
    Live mode commits alert/delivery state before external notification calls.
    """
    now_utc = now_utc or datetime.now(timezone.utc)

    if now_utc.tzinfo is None or now_utc.utcoffset() is None:
        raise ValueError("now_utc must be timezone-aware.")

    now_utc = now_utc.astimezone(timezone.utc)

    medications_query = (
        db.query(Medication)
        .filter(
            Medication.is_active.is_(True),
            Medication.quantity.isnot(None),
        )
        .order_by(Medication.id.asc())
    )

    if not dry_run:
        medications_query = medications_query.with_for_update(
            skip_locked=True
        )

    medications = medications_query.all()

    low_stock_medications = [
        medication
        for medication in medications
        if medication.quantity is not None
        and medication.quantity <= LOW_STOCK_THRESHOLD
    ]

    if dry_run:
        active_alert_count = (
            db.query(MedicationRefillAlert)
            .filter(MedicationRefillAlert.status == "active")
            .count()
        )

        recipient_count = 0

        for medication in low_stock_medications:
            recipient_count += len(
                _get_current_recipients(db, medication.patient_id)
            )

        pending_count = (
            db.query(MedicationRefillAlertDelivery)
            .filter(
                MedicationRefillAlertDelivery.status == "pending"
            )
            .count()
        )

        result = {
            "dry_run": True,
            "low_stock_medications": len(low_stock_medications),
            "active_alerts": active_alert_count,
            "eligible_recipient_slots": recipient_count,
            "pending_deliveries": pending_count,
            "alerts_created": 0,
            "alerts_resolved": 0,
            "notifications_sent": 0,
            "delivery_attempts": 0,
        }

        logger.info("Refill alert dry-run result: %s", result)
        return result

    resolved_count = _resolve_recovered_alerts(
        db,
        now_utc,
    )

    created_count = _create_active_alerts(
        db,
        low_stock_medications,
    )

    active_alerts = (
        db.query(MedicationRefillAlert)
        .filter(MedicationRefillAlert.status == "active")
        .order_by(MedicationRefillAlert.id.asc())
        .all()
    )

    active_alerts = [
        alert
        for alert in active_alerts
        if alert.medication_id
        in {
            medication.id
            for medication in low_stock_medications
        }
    ]

    new_deliveries = _create_missing_deliveries(
        db,
        active_alerts,
    )

    # Persist alert episodes and pending recipients before push calls.
    db.commit()

    sent_count = 0
    attempt_count = 0

    # Leave all deliveries pending while Firebase is disabled.
    # They can be retried after notification delivery is configured.
    if settings.FIREBASE_ENABLED:
        pending_deliveries = (
            db.query(
                MedicationRefillAlertDelivery,
                MedicationRefillAlert,
                Medication,
            )
            .join(
                MedicationRefillAlert,
                MedicationRefillAlert.id
                == MedicationRefillAlertDelivery.alert_id,
            )
            .join(
                Medication,
                Medication.id
                == MedicationRefillAlert.medication_id,
            )
            .filter(
                MedicationRefillAlertDelivery.status == "pending",
                MedicationRefillAlert.status == "active",
                Medication.is_active.is_(True),
                Medication.quantity.isnot(None),
                Medication.quantity <= LOW_STOCK_THRESHOLD,
            )
            .order_by(
                MedicationRefillAlertDelivery.id.asc()
            )
            .with_for_update(
                of=MedicationRefillAlertDelivery,
                skip_locked=True,
            )
            .all()
        )

        recipient_cache = {}

        for delivery, alert, medication in pending_deliveries:
            if alert.id not in recipient_cache:
                recipient_cache[alert.id] = _get_current_recipients(
                    db,
                    alert.patient_id,
                )

            current_recipients = recipient_cache[alert.id]

            current_role = current_recipients.get(
                delivery.recipient_user_id
            )

            # Do not notify a caregiver whose assignment was removed.
            if current_role is None:
                continue

            delivery.recipient_role = current_role
            delivery.attempt_count += 1
            delivery.last_attempt_at = now_utc
            delivery.updated_at = now_utc
            attempt_count += 1

            title, body, data = _delivery_message(
                alert,
                medication,
                current_role,
            )

            try:
                accepted = _send_to_user(
                    db,
                    delivery.recipient_user_id,
                    title,
                    body,
                    data,
                )
            except Exception:
                logger.exception(
                    "Refill alert delivery failed for delivery %s.",
                    delivery.id,
                )
                accepted = 0

            if accepted:
                delivery.status = "sent"
                delivery.sent_at = now_utc
                sent_count += 1

            # Persist each result so a later worker pass retries failures
            # without repeating already recorded successful deliveries.
            db.commit()

    result = {
        "dry_run": False,
        "low_stock_medications": len(low_stock_medications),
        "alerts_created": created_count,
        "alerts_resolved": resolved_count,
        "delivery_records_created": new_deliveries,
        "delivery_attempts": attempt_count,
        "notifications_sent": sent_count,
    }

    logger.info("Refill alert processing result: %s", result)
    return result
