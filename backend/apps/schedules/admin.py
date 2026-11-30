from django.contrib import admin

from apps.schedules.models import DoseRecord, MedicationSchedule, ReminderLog


@admin.register(MedicationSchedule)
class MedicationScheduleAdmin(admin.ModelAdmin):
    list_display = ("id", "medicine", "scheduled_time", "frequency", "units_per_dose", "is_active")
    list_filter = ("frequency", "is_active")


@admin.register(DoseRecord)
class DoseRecordAdmin(admin.ModelAdmin):
    list_display = ("id", "schedule", "scheduled_for", "status", "recorded_at")
    list_filter = ("status", "scheduled_for")


@admin.register(ReminderLog)
class ReminderLogAdmin(admin.ModelAdmin):
    list_display = ("id", "dose_record", "caregiver", "sent_at", "status")
