import os
import uuid
from django.db import models

from apps.patients.models import PatientProfile


def prescription_upload_path(instance, filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower()
    return f"prescriptions/patient_{instance.patient_id}/{uuid.uuid4().hex}{ext}"


class Prescription(models.Model):
    """Uploaded prescription image or PDF awaiting review/confirmation."""

    UPLOADED = "uploaded"
    EXTRACTED = "extracted"
    CONFIRMED = "confirmed"
    FAILED = "failed"

    STATUS_CHOICES = [
        (UPLOADED, "Uploaded"),
        (EXTRACTED, "Draft Extracted (Pending Review)"),
        (CONFIRMED, "Confirmed"),
        (FAILED, "Extraction Failed"),
    ]

    patient = models.ForeignKey(
        PatientProfile,
        on_delete=models.CASCADE,
        related_name="prescriptions",
    )
    file = models.FileField(upload_to=prescription_upload_path)
    original_filename = models.CharField(max_length=255)
    content_type = models.CharField(max_length=120, blank=True, default="")
    uploaded_at = models.DateTimeField(auto_now_add=True)
    processing_status = models.CharField(max_length=24, choices=STATUS_CHOICES, default=UPLOADED)
    extracted_text = models.TextField(blank=True, default="")
    notes = models.TextField(blank=True, default="")

    class Meta:
        db_table = "prescriptions"
        ordering = ["-uploaded_at"]

    def __str__(self) -> str:
        return f"Prescription #{self.id} ({self.original_filename})"


class PrescriptionItem(models.Model):
    """Draft extracted medicine entry requiring patient review and confirmation."""

    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"

    REVIEW_CHOICES = [
        (PENDING_REVIEW, "Pending Review"),
        (APPROVED, "Approved"),
        (REJECTED, "Rejected"),
    ]

    prescription = models.ForeignKey(
        Prescription,
        on_delete=models.CASCADE,
        related_name="items",
    )
    medicine_name = models.CharField(max_length=150)
    strength = models.CharField(max_length=80, blank=True, default="")
    dosage = models.CharField(max_length=120, blank=True, default="1 tablet")
    frequency = models.CharField(max_length=40, blank=True, default="daily")
    duration = models.CharField(max_length=80, blank=True, default="")
    scheduled_time = models.TimeField(default="08:00:00")
    instructions = models.CharField(max_length=255, blank=True, default="")
    review_status = models.CharField(max_length=24, choices=REVIEW_CHOICES, default=PENDING_REVIEW)

    class Meta:
        db_table = "prescription_items"
        ordering = ["id"]

    def __str__(self) -> str:
        return f"{self.medicine_name} {self.strength} [{self.review_status}]"
