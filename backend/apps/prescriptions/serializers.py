import os
from django.conf import settings
from rest_framework import serializers

from apps.prescriptions.models import Prescription, PrescriptionItem


class PrescriptionItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = PrescriptionItem
        fields = [
            "id",
            "medicine_name",
            "strength",
            "dosage",
            "frequency",
            "duration",
            "scheduled_time",
            "instructions",
            "review_status",
        ]
        read_only_fields = ["id"]


class PrescriptionSerializer(serializers.ModelSerializer):
    items = PrescriptionItemSerializer(many=True, read_only=True)
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = Prescription
        fields = [
            "id",
            "original_filename",
            "content_type",
            "uploaded_at",
            "processing_status",
            "extracted_text",
            "notes",
            "file_url",
            "items",
        ]
        read_only_fields = [
            "id",
            "original_filename",
            "content_type",
            "uploaded_at",
            "processing_status",
            "extracted_text",
            "file_url",
        ]

    def get_file_url(self, obj):
        return f"/api/prescriptions/{obj.id}/file/"


class PrescriptionUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    notes = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_file(self, uploaded_file):
        ext = os.path.splitext(uploaded_file.name)[1].lower()
        allowed = getattr(settings, "PRESCRIPTION_ALLOWED_EXTENSIONS", {".jpg", ".jpeg", ".png", ".webp", ".pdf"})
        if ext not in allowed:
            raise serializers.ValidationError(
                f"Unsupported file type '{ext}'. Allowed formats: {', '.join(sorted(allowed))}."
            )
        max_bytes = getattr(settings, "PRESCRIPTION_MAX_UPLOAD_BYTES", 10 * 1024 * 1024)
        if uploaded_file.size > max_bytes:
            raise serializers.ValidationError("File size must not exceed 10 MB.")
        return uploaded_file
