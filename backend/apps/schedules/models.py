from django.db import models

from apps.caregivers.models import CaregiverProfile
from apps.medicines.models import Medicine


class MedicationSchedule(models.Model):
    """Prescribed timing for a patient's medicine."""

    DAILY = "daily"
    ALTERNATE_DAYS = "alternate_days"
    WEEKLY = "weekly"
    AS_NEEDED = "as_needed"

    FREQUENCY_CHOICES = [
        (DAILY, "Daily"),
        (ALTERNATE_DAYS, "Alternate Days"),
        (WEEKLY, "Weekly"),
        (AS_NEEDED, "As Needed"),
    ]

    medicine = models.ForeignKey(
        Medicine,
        on_delete=models.CASCADE,
        related_name="schedules",
    )
    scheduled_time = models.TimeField()
    frequency = models.CharField(max_length=24, choices=FREQUENCY_CHOICES, default=DAILY)
    units_per_dose = models.DecimalField(max_digits=6, decimal_places=2, default=1)
    instructions = models.CharField(max_length=255, blank=True, default="")
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "medication_schedules"
        ordering = ["scheduled_time", "medicine__medicine_name"]

    def __str__(self) -> str:
        return f"{self.medicine.medicine_name} at {self.scheduled_time} ({self.frequency})"


class DoseRecord(models.Model):
    """Concrete scheduled dose instance and its actual taken/missed/pending status."""

    PENDING = "pending"
    TAKEN = "taken"
    MISSED = "missed"

    STATUS_CHOICES = [
        (PENDING, "Pending"),
        (TAKEN, "Taken"),
        (MISSED, "Missed"),
    ]

    schedule = models.ForeignKey(
        MedicationSchedule,
        on_delete=models.CASCADE,
        related_name="dose_records",
    )
    scheduled_for = models.DateField(db_index=True)
    scheduled_datetime = models.DateTimeField(db_index=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=PENDING, db_index=True)
    recorded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "dose_records"
        unique_together = ("schedule", "scheduled_for")
        ordering = ["scheduled_datetime"]

    def __str__(self) -> str:
        return f"{self.schedule.medicine.medicine_name} on {self.scheduled_for} [{self.status}]"


class ReminderLog(models.Model):
    """Audit trail of reminders sent by caregivers for pending doses."""

    SENT = "sent"
    ACKNOWLEDGED = "acknowledged"

    STATUS_CHOICES = [
        (SENT, "Sent"),
        (ACKNOWLEDGED, "Acknowledged"),
    ]

    dose_record = models.ForeignKey(
        DoseRecord,
        on_delete=models.CASCADE,
        related_name="reminder_logs",
    )
    caregiver = models.ForeignKey(
        CaregiverProfile,
        on_delete=models.CASCADE,
        related_name="reminders_sent",
    )
    message = models.CharField(max_length=255, blank=True, default="")
    sent_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=SENT)

    class Meta:
        db_table = "reminder_logs"
        ordering = ["-sent_at"]

    def __str__(self) -> str:
        return f"Reminder by {self.caregiver.user.name} for dose #{self.dose_record_id}"
