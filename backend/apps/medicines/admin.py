from django.contrib import admin

from apps.medicines.models import Medicine


@admin.register(Medicine)
class MedicineAdmin(admin.ModelAdmin):
    list_display = ("id", "medicine_name", "strength", "patient", "status", "is_verified_info")
    list_filter = ("status", "is_verified_info")
    search_fields = ("medicine_name", "patient__user__name")
