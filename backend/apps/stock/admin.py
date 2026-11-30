from django.contrib import admin

from apps.stock.models import MedicineStock, StockAdjustment


@admin.register(MedicineStock)
class MedicineStockAdmin(admin.ModelAdmin):
    list_display = ("id", "medicine", "quantity_remaining", "unit", "updated_at")


@admin.register(StockAdjustment)
class StockAdjustmentAdmin(admin.ModelAdmin):
    list_display = ("id", "stock", "delta", "reason", "adjusted_by", "created_at")
