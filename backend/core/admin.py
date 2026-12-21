
from django.contrib import admin

from .models import (
    Role,
    UserProfile,
    PatientProfile,
    CaregiverProfile,
    CaregiverAssignment,
    HealthCondition,
    Medicine,
    DosageSchedule,
    ScheduledDose,
)


@admin.register(Role)
class RoleAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "description")
    search_fields = ("name",)


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "phone_number", "created_at")
    list_filter = ("role",)
    search_fields = ("user__username", "user__email")


@admin.register(PatientProfile)
class PatientProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "date_of_birth", "created_at")
    search_fields = ("user__username", "user__email")


@admin.register(CaregiverProfile)
class CaregiverProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "relationship", "created_at")
    search_fields = ("user__username", "user__email")


@admin.register(CaregiverAssignment)
class CaregiverAssignmentAdmin(admin.ModelAdmin):
    list_display = ("patient", "caregiver", "status", "created_at")
    list_filter = ("status",)


@admin.register(HealthCondition)
class HealthConditionAdmin(admin.ModelAdmin):
    list_display = ("patient", "condition_name", "diagnosed_date")
    search_fields = ("condition_name",)


admin.site.register(Medicine)
admin.site.register(DosageSchedule)
admin.site.register(ScheduledDose)
