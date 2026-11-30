from django.db import models

from apps.patients.models import PatientProfile


class Medicine(models.Model):
    """Medication record belonging to a specific patient."""

    ACTIVE = "active"
    INACTIVE = "inactive"
    DISCONTINUED = "discontinued"
    STATUS_CHOICES = [
        (ACTIVE, "Active"),
        (INACTIVE, "Inactive"),
        (DISCONTINUED, "Discontinued"),
    ]

    patient = models.ForeignKey(
        PatientProfile,
        on_delete=models.CASCADE,
        related_name="medicines",
    )
    medicine_name = models.CharField(max_length=150)
    strength = models.CharField(max_length=80)
    dosage_instructions = models.CharField(max_length=255, blank=True, default="")
    purpose = models.CharField(max_length=255, blank=True, default="")
    composition = models.TextField(blank=True, default="")
    prescribing_info = models.TextField(blank=True, default="")
    notes = models.TextField(blank=True, default="")
    is_verified_info = models.BooleanField(
        default=False,
        help_text="True only when composition/purpose was explicitly verified from prescription or pharmacist.",
    )
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=ACTIVE, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "medicines"
        ordering = ["status", "medicine_name"]

    def __str__(self) -> str:
        return f"{self.medicine_name} {self.strength} ({self.patient.user.name})"
