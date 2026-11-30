from datetime import date
from decimal import Decimal
import re
from django.db import transaction
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import Role
from apps.accounts.permissions import IsPatient
from apps.caregivers.models import CaregiverAssignment
from apps.medicines.models import Medicine
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.patients.views import get_or_create_patient_profile
from apps.prescriptions.models import Prescription, PrescriptionItem
from apps.prescriptions.serializers import (
    PrescriptionItemSerializer,
    PrescriptionSerializer,
    PrescriptionUploadSerializer,
)
from apps.prescriptions.services import extract_draft_items_from_prescription
from apps.schedules.models import MedicationSchedule
from apps.schedules.services import ensure_dose_records_for_patient
from apps.stock.models import MedicineStock


def _parse_units_from_dosage(dosage_text: str) -> Decimal:
    match = re.search(r"(\d+(?:\.\d+)?)", dosage_text or "")
    if match:
        val = Decimal(match.group(1))
        if 0 < val <= 20:
            return val
    return Decimal("1")


class PrescriptionListView(generics.ListAPIView):
    """List uploaded prescriptions belonging to the logged-in patient."""

    permission_classes = [IsPatient]
    serializer_class = PrescriptionSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        return Prescription.objects.filter(patient=profile).prefetch_related("items")


class PrescriptionUploadView(APIView):
    """Upload a prescription image or PDF securely and generate draft extraction items."""

    permission_classes = [IsPatient]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        profile = get_or_create_patient_profile(request.user)
        serializer = PrescriptionUploadSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uploaded_file = serializer.validated_data["file"]
        prescription = Prescription.objects.create(
            patient=profile,
            file=uploaded_file,
            original_filename=uploaded_file.name,
            content_type=getattr(uploaded_file, "content_type", "") or "",
            notes=serializer.validated_data.get("notes", ""),
            processing_status=Prescription.UPLOADED,
        )
        extract_draft_items_from_prescription(prescription)

        create_notification(
            user=request.user,
            notification_type=Notification.PRESCRIPTION_STATUS,
            message=(
                f"Prescription '{prescription.original_filename}' uploaded. "
                "Please review and confirm extracted details before adding medicines."
            ),
            related_url="/patient/prescriptions",
        )

        return Response(PrescriptionSerializer(prescription).data, status=status.HTTP_201_CREATED)


class PrescriptionDetailView(generics.RetrieveAPIView):
    """View a specific prescription and its draft extracted items."""

    permission_classes = [IsPatient]
    serializer_class = PrescriptionSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        return Prescription.objects.filter(patient=profile).prefetch_related("items")


class PrescriptionFileView(APIView):
    """Serve prescription file only to the owning patient or an actively assigned caregiver."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk: int):
        prescription = get_object_or_404(Prescription.objects.select_related("patient__user"), pk=pk)
        user = request.user

        if user.role == Role.PATIENT:
            if prescription.patient.user_id != user.id:
                raise PermissionDenied("You cannot access another patient's prescription.")
        elif user.role == Role.CAREGIVER:
            is_assigned = CaregiverAssignment.objects.filter(
                caregiver__user=user,
                patient=prescription.patient,
                status=CaregiverAssignment.ACTIVE,
            ).exists()
            if not is_assigned:
                raise PermissionDenied("You are not assigned to this patient.")
        elif user.role != Role.ADMIN and not user.is_superuser:
            raise PermissionDenied("Permission denied.")

        if not prescription.file:
            return Response({"detail": "File not found."}, status=status.HTTP_404_NOT_FOUND)

        return FileResponse(
            prescription.file.open("rb"),
            content_type=prescription.content_type or "application/octet-stream",
            as_attachment=False,
            filename=prescription.original_filename,
        )


class PrescriptionConfirmView(APIView):
    """
    Confirm reviewed draft prescription entries and create Medicines, Stock, and Schedules.
    Requires explicit patient confirmation before modifying active records.
    """

    permission_classes = [IsPatient]

    @transaction.atomic
    def post(self, request, pk: int):
        profile = get_or_create_patient_profile(request.user)
        prescription = get_object_or_404(Prescription, pk=pk, patient=profile)

        items_payload = request.data.get("items")
        if not isinstance(items_payload, list) or len(items_payload) == 0:
            return Response(
                {"detail": "Provide at least one reviewed medicine item to confirm."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        approved_items = []
        PrescriptionItem.objects.filter(prescription=prescription).delete()

        today = timezone.localdate()
        created_medicines = []

        for raw_item in items_payload:
            item_serializer = PrescriptionItemSerializer(data=raw_item)
            item_serializer.is_valid(raise_exception=True)
            data = item_serializer.validated_data
            review_status = data.get("review_status", PrescriptionItem.APPROVED)
            if review_status != PrescriptionItem.REJECTED:
                review_status = PrescriptionItem.APPROVED

            saved_item = PrescriptionItem.objects.create(
                prescription=prescription,
                medicine_name=data["medicine_name"],
                strength=data.get("strength", "") or "As prescribed",
                dosage=data.get("dosage", "1 tablet"),
                frequency=data.get("frequency", "daily") or "daily",
                duration=data.get("duration", ""),
                scheduled_time=data.get("scheduled_time") or "08:00:00",
                instructions=data.get("instructions", ""),
                review_status=review_status,
            )
            if review_status == PrescriptionItem.APPROVED:
                approved_items.append(saved_item)

                med = Medicine.objects.create(
                    patient=profile,
                    medicine_name=saved_item.medicine_name,
                    strength=saved_item.strength,
                    dosage_instructions=saved_item.dosage,
                    prescribing_info=f"Confirmed from prescription: {prescription.original_filename}",
                    notes=saved_item.instructions,
                    is_verified_info=False,
                    start_date=today,
                    status=Medicine.ACTIVE,
                )
                initial_qty = Decimal(str(raw_item.get("initial_stock", 0) or 0))
                MedicineStock.objects.create(
                    medicine=med,
                    quantity_remaining=max(initial_qty, Decimal("0")),
                    unit=raw_item.get("stock_unit", "tablets") or "tablets",
                )
                freq = saved_item.frequency
                if freq not in dict(MedicationSchedule.FREQUENCY_CHOICES):
                    freq = MedicationSchedule.DAILY
                MedicationSchedule.objects.create(
                    medicine=med,
                    scheduled_time=saved_item.scheduled_time,
                    frequency=freq,
                    units_per_dose=_parse_units_from_dosage(saved_item.dosage),
                    instructions=saved_item.instructions,
                    start_date=today,
                    is_active=True,
                )
                created_medicines.append(med.id)

        if not approved_items:
            return Response(
                {"detail": "At least one medicine item must be approved to confirm."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ensure_dose_records_for_patient(profile, today)
        prescription.processing_status = Prescription.CONFIRMED
        prescription.save(update_fields=["processing_status"])

        create_notification(
            user=request.user,
            notification_type=Notification.PRESCRIPTION_STATUS,
            message=f"Confirmed {len(approved_items)} medicine(s) from '{prescription.original_filename}'.",
            related_url="/patient/medicines",
        )

        return Response(
            {
                "message": f"Added {len(approved_items)} medicine(s) and schedule(s) from prescription.",
                "created_medicine_ids": created_medicines,
                "prescription": PrescriptionSerializer(prescription).data,
            },
            status=status.HTTP_200_OK,
        )
