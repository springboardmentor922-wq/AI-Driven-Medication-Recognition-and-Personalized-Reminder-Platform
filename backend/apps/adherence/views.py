from datetime import date, timedelta
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied
from rest_framework.views import APIView
from rest_framework.response import Response

from apps.accounts.permissions import IsCaregiver, IsPatient
from apps.adherence.services import calculate_adherence_report, default_date_range
from apps.caregivers.serializers import CaregiverAssignedPatientSerializer
from apps.caregivers.views import get_assigned_patient_ids, get_or_create_caregiver_profile
from apps.medicines.models import Medicine
from apps.notifications.models import Notification
from apps.patients.models import PatientProfile
from apps.patients.views import get_or_create_patient_profile
from apps.schedules.models import DoseRecord
from apps.schedules.serializers import DoseRecordSerializer
from apps.schedules.services import ensure_dose_records_for_patient, sync_dose_statuses_and_alerts
from apps.stock.models import MedicineStock
from apps.stock.serializers import MedicineStockSerializer
from apps.stock.services import notify_if_low_stock


def _parse_range(request, default_days: int = 7) -> tuple[date, date, str]:
    default_start, default_end = default_date_range(default_days)
    start_str = request.query_params.get("start_date")
    end_str = request.query_params.get("end_date")
    group_by = request.query_params.get("group_by", "daily")
    if group_by not in ("daily", "weekly", "monthly"):
        group_by = "daily"
    try:
        start_date = date.fromisoformat(start_str) if start_str else default_start
    except ValueError:
        start_date = default_start
    try:
        end_date = date.fromisoformat(end_str) if end_str else default_end
    except ValueError:
        end_date = default_end
    if end_date < start_date:
        start_date, end_date = end_date, start_date
    return start_date, end_date, group_by


class PatientAdherenceView(APIView):
    """Patient adherence report for a selected date range."""

    permission_classes = [IsPatient]

    def get(self, request):
        profile = get_or_create_patient_profile(request.user)
        sync_dose_statuses_and_alerts(profile)
        start_date, end_date, group_by = _parse_range(request, default_days=7)
        report = calculate_adherence_report(
            patient_ids=[profile.id],
            start_date=start_date,
            end_date=end_date,
            group_by=group_by,
        )
        return Response(report)


class PatientDashboardView(APIView):
    """Live patient dashboard summary cards, today's schedule, adherence chart, and stock summary."""

    permission_classes = [IsPatient]

    def get(self, request):
        profile = get_or_create_patient_profile(request.user)
        today = timezone.localdate()
        ensure_dose_records_for_patient(profile, today)
        sync_dose_statuses_and_alerts(profile)

        total_medicines = Medicine.objects.filter(patient=profile, status=Medicine.ACTIVE).count()
        today_doses = (
            DoseRecord.objects.filter(schedule__medicine__patient=profile, scheduled_for=today)
            .select_related("schedule__medicine", "schedule__medicine__patient__user")
            .prefetch_related("reminder_logs__caregiver__user")
            .order_by("scheduled_datetime")
        )

        doses_today_count = today_doses.count()
        doses_taken_count = today_doses.filter(status=DoseRecord.TAKEN).count()
        doses_missed_count = today_doses.filter(status=DoseRecord.MISSED).count()
        doses_pending_count = today_doses.filter(status=DoseRecord.PENDING).count()

        start_7d = today - timedelta(days=6)
        adherence = calculate_adherence_report(
            patient_ids=[profile.id],
            start_date=start_7d,
            end_date=today,
            group_by="daily",
        )

        stocks = (
            MedicineStock.objects.filter(medicine__patient=profile, medicine__status=Medicine.ACTIVE)
            .select_related("medicine", "medicine__patient__user")
            .prefetch_related("medicine__schedules")
            .order_by("medicine__medicine_name")
        )
        for stock in stocks:
            notify_if_low_stock(stock)
        stock_data = MedicineStockSerializer(stocks, many=True).data
        refill_alerts = [s for s in stock_data if s["needs_refill"]]
        unread_notifications = Notification.objects.filter(user=request.user, is_read=False).count()

        return Response(
            {
                "summary": {
                    "total_medicines": total_medicines,
                    "doses_today": doses_today_count,
                    "doses_taken": doses_taken_count,
                    "doses_missed": doses_missed_count,
                    "doses_pending": doses_pending_count,
                    "refill_alerts_count": len(refill_alerts),
                    "unread_notifications": unread_notifications,
                },
                "today_schedule": DoseRecordSerializer(today_doses, many=True).data,
                "adherence": adherence,
                "stock_summary": stock_data[:6],
                "refill_alerts": refill_alerts,
            }
        )


class CaregiverAdherenceView(APIView):
    """Adherence report across assigned patients or for a single assigned patient."""

    permission_classes = [IsCaregiver]

    def get(self, request):
        caregiver = get_or_create_caregiver_profile(request.user)
        assigned_ids = get_assigned_patient_ids(caregiver)
        patient_id_param = request.query_params.get("patient_id")

        if patient_id_param:
            pid = int(patient_id_param)
            if pid not in assigned_ids:
                raise PermissionDenied("You are not assigned to this patient.")
            target_ids = [pid]
        else:
            target_ids = assigned_ids

        for patient in PatientProfile.objects.filter(id__in=target_ids).select_related("user"):
            sync_dose_statuses_and_alerts(patient)

        start_date, end_date, group_by = _parse_range(request, default_days=7)
        report = calculate_adherence_report(
            patient_ids=target_ids,
            start_date=start_date,
            end_date=end_date,
            group_by=group_by,
        )

        # Include patient-wise breakdown for caregiver overview
        per_patient = []
        for patient in PatientProfile.objects.filter(id__in=assigned_ids).select_related("user"):
            p_report = calculate_adherence_report(
                patient_ids=[patient.id],
                start_date=start_date,
                end_date=end_date,
                group_by=group_by,
            )
            per_patient.append(
                {
                    "patient_id": patient.id,
                    "patient_name": patient.user.name,
                    **p_report["summary"],
                }
            )

        report["patient_breakdown"] = per_patient
        return Response(report)


class CaregiverDashboardView(APIView):
    """Live caregiver dashboard restricted strictly to assigned patients."""

    permission_classes = [IsCaregiver]

    def get(self, request):
        caregiver = get_or_create_caregiver_profile(request.user)
        assigned_ids = get_assigned_patient_ids(caregiver)
        today = timezone.localdate()

        patients = (
            PatientProfile.objects.filter(id__in=assigned_ids)
            .select_related("user")
            .prefetch_related("health_conditions", "medicines")
            .order_by("user__name")
        )
        for patient in patients:
            ensure_dose_records_for_patient(patient, today)
            sync_dose_statuses_and_alerts(patient)

        today_doses = (
            DoseRecord.objects.filter(schedule__medicine__patient_id__in=assigned_ids, scheduled_for=today)
            .select_related("schedule__medicine", "schedule__medicine__patient__user")
            .prefetch_related("reminder_logs__caregiver__user")
            .order_by("scheduled_datetime")
        )

        doses_taken_today = today_doses.filter(status=DoseRecord.TAKEN).count()
        doses_missed_today = today_doses.filter(status=DoseRecord.MISSED).count()
        doses_pending_today = today_doses.filter(status=DoseRecord.PENDING).count()

        stocks = (
            MedicineStock.objects.filter(
                medicine__patient_id__in=assigned_ids,
                medicine__status=Medicine.ACTIVE,
            )
            .select_related("medicine", "medicine__patient__user")
            .prefetch_related("medicine__schedules")
        )
        for stock in stocks:
            notify_if_low_stock(stock)
        stock_data = MedicineStockSerializer(stocks, many=True).data
        refill_alerts = [s for s in stock_data if s["needs_refill"]]

        start_7d = today - timedelta(days=6)
        adherence = calculate_adherence_report(
            patient_ids=assigned_ids,
            start_date=start_7d,
            end_date=today,
            group_by="daily",
        )

        serialized_doses = DoseRecordSerializer(today_doses, many=True).data
        attention_doses = [
            d for d in serialized_doses if d["status"] == DoseRecord.MISSED or d["reminder_eligible"]
        ]
        unread_notifications = Notification.objects.filter(user=request.user, is_read=False).count()

        return Response(
            {
                "summary": {
                    "assigned_patients_count": len(assigned_ids),
                    "doses_taken_today": doses_taken_today,
                    "missed_doses": doses_missed_today,
                    "pending_doses": doses_pending_today,
                    "refill_alerts_count": len(refill_alerts),
                    "unread_notifications": unread_notifications,
                },
                "assigned_patients": CaregiverAssignedPatientSerializer(patients, many=True).data,
                "today_schedule": serialized_doses,
                "adherence": adherence,
                "attention_doses": attention_doses,
                "refill_alerts": refill_alerts,
            }
        )
