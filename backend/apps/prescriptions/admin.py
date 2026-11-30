from django.contrib import admin

from apps.prescriptions.models import Prescription, PrescriptionItem


@admin.register(Prescription)
class PrescriptionAdmin(admin.ModelAdmin):
    list_display = ("id", "patient", "original_filename", "processing_status", "uploaded_at")
    list_filter = ("processing_status",)


@admin.register(PrescriptionItem)
class PrescriptionItemAdmin(admin.ModelAdmin):
    list_display = ("id", "prescription", "medicine_name", "strength", "review_status")
    list_filter = ("review_status",)
