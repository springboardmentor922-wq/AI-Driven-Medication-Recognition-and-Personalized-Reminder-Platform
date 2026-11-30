from datetime import date
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsCaregiver, IsPatient
from apps.caregivers.models import CaregiverAssignment
from apps.caregivers.views import get_assigned_patient_ids, get_or_create_caregiver_profile
from apps.medicines.models import Medicine
from apps.notifications.models import Notification
from apps.notifications.services import create_notification
from apps.patients.models import PatientProfile
from apps.patients.views import get_or_create_patient_profile
from apps.schedules.models import DoseRecord, MedicationSchedule, ReminderLog
from apps.schedules.serializers import (
    DoseRecordSerializer,
    MedicationScheduleSerializer,
    ReminderLogSerializer,
)
from apps.schedules.services import (
    CAREGIVER_REMINDER_DELAY_MINUTES,
    ensure_dose_records_for_patient,
    sync_dose_statuses_and_alerts,
)
from apps.stock.services import consume_stock_for_dose


def _parse_date(date_str: str | None, fallback: date) -> date:
    if not date_str:
        return fallback
    try:
        return date.fromisoformat(date_str)
    except ValueError:
        return fallback


class MedicationScheduleListCreateView(generics.ListCreateAPIView):
    """List or create medication schedule entries for the logged-in patient."""

    permission_classes = [IsPatient]
    serializer_class = MedicationScheduleSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        qs = MedicationSchedule.objects.filter(medicine__patient=profile).select_related("medicine")
        medicine_id = self.request.query_params.get("medicine_id")
        if medicine_id:
            qs = qs.filter(medicine_id=medicine_id)
        return qs

    def perform_create(self, serializer):
        profile = get_or_create_patient_profile(self.request.user)
        medicine = serializer.validated_data["medicine"]
        if medicine.patient_id != profile.id:
            raise PermissionDenied("You can only schedule your own medicines.")
        schedule = serializer.save()
        today = timezone.localdate()
        ensure_dose_records_for_patient(profile, today)
        if schedule.start_date != today:
            ensure_dose_records_for_patient(profile, schedule.start_date)


class MedicationScheduleDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve, update, or deactivate a medication schedule."""

    permission_classes = [IsPatient]
    serializer_class = MedicationScheduleSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        return MedicationSchedule.objects.filter(medicine__patient=profile).select_related("medicine")


class PatientDailyDosesView(APIView):
    """Return all dose records for a specific date (defaults to today) for the logged-in patient."""

    permission_classes = [IsPatient]

    def get(self, request):
        profile = get_or_create_patient_profile(request.user)
        target_date = _parse_date(request.query_params.get("date"), timezone.localdate())
        ensure_dose_records_for_patient(profile, target_date)
        sync_dose_statuses_and_alerts(profile)

        doses = (
            DoseRecord.objects.filter(
                schedule__medicine__patient=profile,
                scheduled_for=target_date,
            )
            .select_related("schedule__medicine", "schedule__medicine__patient__user")
            .prefetch_related("reminder_logs__caregiver__user")
            .order_by("scheduled_datetime")
        )
        status_filter = request.query_params.get("status")
        if status_filter in (DoseRecord.PENDING, DoseRecord.TAKEN, DoseRecord.MISSED):
            doses = doses.filter(status=status_filter)

        return Response(
            {
                "date": target_date.isoformat(),
                "results": DoseRecordSerializer(doses, many=True).data,
            }
        )


class MarkDoseTakenView(APIView):
    """Mark a patient's scheduled dose as Taken and deduct stock atomically."""

    permission_classes = [IsPatient]

    @transaction.atomic
    def post(self, request, pk: int):
        profile = get_or_create_patient_profile(request.user)
        dose = get_object_or_404(
            DoseRecord.objects.select_for_update().select_related("schedule__medicine"),
            pk=pk,
            schedule__medicine__patient=profile,
        )
        if dose.status == DoseRecord.TAKEN:
            return Response(DoseRecordSerializer(dose).data, status=status.HTTP_200_OK)

        dose.status = DoseRecord.TAKEN
        dose.recorded_at = timezone.now()
        dose.save(update_fields=["status", "recorded_at"])

        consume_stock_for_dose(
            dose.schedule.medicine,
            dose.schedule.units_per_dose,
            user=request.user,
        )
        return Response(DoseRecordSerializer(dose).data, status=status.HTTP_200_OK)


class PatientDoseHistoryView(APIView):
    """Date-wise medication history with date range and medicine filters."""

    permission_classes = [IsPatient]

    def get(self, request):
        profile = get_or_create_patient_profile(request.user)
        sync_dose_statuses_and_alerts(profile)

        qs = (
            DoseRecord.objects.filter(schedule__medicine__patient=profile)
            .exclude(status=DoseRecord.PENDING)
            .select_related("schedule__medicine", "schedule__medicine__patient__user")
            .order_by("-scheduled_for", "-scheduled_datetime")
        )

        # Allow optional include_pending=true if desired, default shows taken & missed per spec 6.5
        if request.query_params.get("include_pending") == "true":
            qs = (
                DoseRecord.objects.filter(schedule__medicine__patient=profile)
                .select_related("schedule__medicine", "schedule__medicine__patient__user")
                .order_by("-scheduled_for", "-scheduled_datetime")
            )

        start_date_str = request.query_params.get("start_date")
        end_date_str = request.query_params.get("end_date")
        medicine_id = request.query_params.get("medicine_id")
        status_filter = request.query_params.get("status")

        if start_date_str:
            qs = qs.filter(scheduled_for__gte=_parse_date(start_date_str, timezone.localdate()))
        if end_date_str:
            qs = qs.filter(scheduled_for__lte=_parse_date(end_date_str, timezone.localdate()))
        if medicine_id:
            qs = qs.filter(schedule__medicine_id=medicine_id)
        if status_filter in (DoseRecord.TAKEN, DoseRecord.MISSED, DoseRecord.PENDING):
            qs = qs.filter(status=status_filter)

        taken_count = qs.filter(status=DoseRecord.TAKEN).count()
        missed_count = qs.filter(status=DoseRecord.MISSED).count()

        return Response(
            {
                "summary": {
                    "taken": taken_count,
                    "missed": missed_count,
                    "total": taken_count + missed_count,
                },
                "results": DoseRecordSerializer(qs[:200], many=True).data,
            }
        )


class CaregiverSchedulesView(APIView):
    """View daily medication schedules across all patients assigned to the caregiver."""

    permission_classes = [IsCaregiver]

    def get(self, request):
        caregiver = get_or_create_caregiver_profile(request.user)
        patient_ids = get_assigned_patient_ids(caregiver)
        target_date = _parse_date(request.query_params.get("date"), timezone.localdate())

        patient_filter = request.query_params.get("patient_id")
        if patient_filter:
            pid = int(patient_filter)
            if pid not in patient_ids:
                raise PermissionDenied("You are not assigned to this patient.")
            scoped_ids = [pid]
        else:
            scoped_ids = patient_ids

        for patient in PatientProfile.objects.filter(id__in=scoped_ids).select_related("user"):
            ensure_dose_records_for_patient(patient, target_date)
            sync_dose_statuses_and_alerts(patient)

        doses = (
            DoseRecord.objects.filter(
                schedule__medicine__patient_id__in=scoped_ids,
                scheduled_for=target_date,
            )
            .select_related("schedule__medicine", "schedule__medicine__patient__user")
            .prefetch_related("reminder_logs__caregiver__user")
            .order_by("scheduled_datetime")
        )
        status_filter = request.query_params.get("status")
        if status_filter in (DoseRecord.PENDING, DoseRecord.TAKEN, DoseRecord.MISSED):
            doses = doses.filter(status=status_filter)

        return Response(
            {
                "date": target_date.isoformat(),
                "results": DoseRecordSerializer(doses, many=True).data,
            }
        )


class CaregiverSendReminderView(APIView):
    """Send a reminder for a pending dose that has passed the 5-minute threshold."""

    permission_classes = [IsCaregiver]

    def post(self, request):
        caregiver = get_or_create_caregiver_profile(request.user)
        dose_id = request.data.get("dose_record_id")
        if not dose_id:
            return Response({"detail": "dose_record_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        dose = get_object_or_404(
            DoseRecord.objects.select_related("schedule__medicine__patient__user"),
            pk=dose_id,
        )
        patient = dose.schedule.medicine.patient
        is_assigned = CaregiverAssignment.objects.filter(
            caregiver=caregiver,
            patient=patient,
            status=CaregiverAssignment.ACTIVE,
        ).exists()
        if not is_assigned:
            raise PermissionDenied("You are not assigned to this patient.")

        if dose.status != DoseRecord.PENDING:
            return Response(
                {"detail": f"Cannot send a reminder because the dose is already {dose.status}."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.localtime()
        eligible_at = dose.scheduled_datetime + timezone.timedelta(minutes=CAREGIVER_REMINDER_DELAY_MINUTES)
        if now < eligible_at:
            return Response(
                {
                    "detail": (
                        f"Caregiver reminders become available {CAREGIVER_REMINDER_DELAY_MINUTES} "
                        f"minutes after the scheduled dose time."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        med = dose.schedule.medicine
        custom_msg = request.data.get("message", "").strip()
        time_str = timezone.localtime(dose.scheduled_datetime).strftime("%I:%M %p")
        reminder_msg = custom_msg or (
            f"Friendly reminder from {caregiver.user.name}: please check your {med.medicine_name} "
            f"({med.strength}) dose scheduled for {time_str}."
        )

        reminder_log = ReminderLog.objects.create(
            dose_record=dose,
            caregiver=caregiver,
            message=reminder_msg,
            status=ReminderLog.SENT,
        )

        create_notification(
            user=patient.user,
            notification_type=Notification.CAREGIVER_REMINDER,
            message=reminder_msg,
            related_url="/patient/schedule",
        )

        return Response(ReminderLogSerializer(reminder_log).data, status=status.HTTP_201_CREATED)
