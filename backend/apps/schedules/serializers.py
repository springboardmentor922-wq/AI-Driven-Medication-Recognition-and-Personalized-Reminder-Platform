from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers

from apps.schedules.models import DoseRecord, MedicationSchedule, ReminderLog
from apps.schedules.services import CAREGIVER_REMINDER_DELAY_MINUTES


class MedicationScheduleSerializer(serializers.ModelSerializer):
    medicine_name = serializers.CharField(source="medicine.medicine_name", read_only=True)
    strength = serializers.CharField(source="medicine.strength", read_only=True)
    medicine_status = serializers.CharField(source="medicine.status", read_only=True)

    class Meta:
        model = MedicationSchedule
        fields = [
            "id",
            "medicine",
            "medicine_name",
            "strength",
            "medicine_status",
            "scheduled_time",
            "frequency",
            "units_per_dose",
            "instructions",
            "start_date",
            "end_date",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]

    def validate(self, attrs):
        start_date = attrs.get("start_date") or (self.instance.start_date if self.instance else None)
        end_date = attrs.get("end_date") if "end_date" in attrs else (self.instance.end_date if self.instance else None)
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError({"end_date": "End date cannot be earlier than start date."})
        return attrs


class ReminderLogSerializer(serializers.ModelSerializer):
    caregiver_name = serializers.CharField(source="caregiver.user.name", read_only=True)

    class Meta:
        model = ReminderLog
        fields = ["id", "dose_record", "caregiver_name", "message", "sent_at", "status"]


class DoseRecordSerializer(serializers.ModelSerializer):
    medicine_id = serializers.IntegerField(source="schedule.medicine_id", read_only=True)
    medicine_name = serializers.CharField(source="schedule.medicine.medicine_name", read_only=True)
    strength = serializers.CharField(source="schedule.medicine.strength", read_only=True)
    units_per_dose = serializers.DecimalField(
        source="schedule.units_per_dose",
        max_digits=6,
        decimal_places=2,
        read_only=True,
    )
    scheduled_time = serializers.TimeField(source="schedule.scheduled_time", read_only=True)
    instructions = serializers.CharField(source="schedule.instructions", read_only=True)
    dosage_instructions = serializers.CharField(source="schedule.medicine.dosage_instructions", read_only=True)
    patient_id = serializers.IntegerField(source="schedule.medicine.patient_id", read_only=True)
    patient_name = serializers.CharField(source="schedule.medicine.patient.user.name", read_only=True)
    reminder_eligible = serializers.SerializerMethodField()
    last_reminder = serializers.SerializerMethodField()

    class Meta:
        model = DoseRecord
        fields = [
            "id",
            "schedule",
            "medicine_id",
            "medicine_name",
            "strength",
            "units_per_dose",
            "scheduled_for",
            "scheduled_time",
            "scheduled_datetime",
            "instructions",
            "dosage_instructions",
            "patient_id",
            "patient_name",
            "status",
            "recorded_at",
            "reminder_eligible",
            "last_reminder",
        ]

    def get_reminder_eligible(self, obj):
        if obj.status != DoseRecord.PENDING:
            return False
        now = timezone.localtime()
        return now >= (obj.scheduled_datetime + timedelta(minutes=CAREGIVER_REMINDER_DELAY_MINUTES))

    def get_last_reminder(self, obj):
        latest = obj.reminder_logs.first()
        return ReminderLogSerializer(latest).data if latest else None
