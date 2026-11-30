from django.contrib import admin

from apps.patients.models import HealthCondition, PatientProfile


@admin.register(PatientProfile)
class PatientProfileAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "date_of_birth", "contact_number")
    search_fields = ("user__name", "user__email", "contact_number")


@admin.register(HealthCondition)
class HealthConditionAdmin(admin.ModelAdmin):
    list_display = ("id", "patient", "condition_name", "diagnosed_date")
    search_fields = ("condition_name", "patient__user__name")
