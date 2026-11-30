from django.contrib import admin

from apps.caregivers.models import CaregiverAssignment, CaregiverProfile


@admin.register(CaregiverProfile)
class CaregiverProfileAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "contact_number")
    search_fields = ("user__name", "user__email", "contact_number")


@admin.register(CaregiverAssignment)
class CaregiverAssignmentAdmin(admin.ModelAdmin):
    list_display = ("id", "caregiver", "patient", "status", "assigned_at")
    list_filter = ("status",)
