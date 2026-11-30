from django.conf import settings
from django.db import models

from apps.patients.models import PatientProfile


class CaregiverProfile(models.Model):
    """Profile details for a Caregiver user."""

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="caregiver_profile",
    )
    contact_number = models.CharField(max_length=32, blank=True, default="")
    relationship_notes = models.CharField(max_length=255, blank=True, default="")
    missed_dose_alerts = models.BooleanField(default=True)
    low_stock_alerts = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "caregiver_profiles"

    def __str__(self) -> str:
        return f"CaregiverProfile({self.user.name})"


class CaregiverAssignment(models.Model):
    """Connects caregivers to their assigned patients."""

    ACTIVE = "active"
    INACTIVE = "inactive"
    STATUS_CHOICES = [
        (ACTIVE, "Active"),
        (INACTIVE, "Inactive"),
    ]

    caregiver = models.ForeignKey(
        CaregiverProfile,
        on_delete=models.CASCADE,
        related_name="assignments",
    )
    patient = models.ForeignKey(
        PatientProfile,
        on_delete=models.CASCADE,
        related_name="caregiver_assignments",
    )
    assigned_at = models.DateTimeField(auto_now_add=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=ACTIVE, db_index=True)

    class Meta:
        db_table = "caregiver_assignments"
        unique_together = ("caregiver", "patient")
        ordering = ["-assigned_at"]

    def __str__(self) -> str:
        return f"{self.caregiver.user.name} -> {self.patient.user.name} ({self.status})"
