from datetime import date
from django.conf import settings
from django.db import models


class PatientProfile(models.Model):
    """Profile and health contact details for a Patient user."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="patient_profile",
    )
    date_of_birth = models.DateField(null=True, blank=True)
    contact_number = models.CharField(max_length=32, blank=True, default="")
    emergency_contact = models.CharField(max_length=120, blank=True, default="")
    blood_group = models.CharField(max_length=16, blank=True, default="")
    address = models.TextField(blank=True, default="")
    upcoming_dose_reminders = models.BooleanField(default=True)
    low_stock_alerts = models.BooleanField(default=True)
    missed_dose_alerts = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "patient_profiles"

    @property
    def age(self) -> int | None:
        if not self.date_of_birth:
            return None
        today = date.today()
        return (
            today.year
            - self.date_of_birth.year
            - ((today.month, today.day) < (self.date_of_birth.month, self.date_of_birth.day))
        )

    def __str__(self) -> str:
        return f"PatientProfile({self.user.name})"


class HealthCondition(models.Model):
    """Basic health conditions recorded for a patient."""

    patient = models.ForeignKey(
        PatientProfile,
        on_delete=models.CASCADE,
        related_name="health_conditions",
    )
    condition_name = models.CharField(max_length=150)
    notes = models.TextField(blank=True, default="")
    diagnosed_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "health_conditions"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.condition_name} ({self.patient.user.name})"
