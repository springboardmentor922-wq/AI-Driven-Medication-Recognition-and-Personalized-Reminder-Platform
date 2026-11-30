from django.conf import settings
from django.db import models


class Notification(models.Model):
    """User notifications for reminders, missed doses, low stock, and updates."""

    UPCOMING_DOSE = "upcoming_dose"
    MISSED_DOSE = "missed_dose"
    PENDING_REMINDER = "pending_reminder"
    CAREGIVER_REMINDER = "caregiver_reminder"
    LOW_STOCK = "low_stock"
    PRESCRIPTION_STATUS = "prescription_status"
    ASSIGNMENT_UPDATE = "assignment_update"

    TYPE_CHOICES = [
        (UPCOMING_DOSE, "Upcoming Dose"),
        (MISSED_DOSE, "Missed Dose"),
        (PENDING_REMINDER, "Pending Dose Reminder"),
        (CAREGIVER_REMINDER, "Caregiver Reminder"),
        (LOW_STOCK, "Low Stock Alert"),
        (PRESCRIPTION_STATUS, "Prescription Status"),
        (ASSIGNMENT_UPDATE, "Assignment Update"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    notification_type = models.CharField(max_length=32, choices=TYPE_CHOICES, db_index=True)
    message = models.TextField()
    related_url = models.CharField(max_length=255, blank=True, default="")
    dedupe_key = models.CharField(max_length=128, blank=True, default="", db_index=True)
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "notifications"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"[{self.notification_type}] {self.user.email}: {self.message[:40]}"
