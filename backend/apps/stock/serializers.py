from decimal import Decimal
from rest_framework import serializers

from apps.stock.models import MedicineStock, StockAdjustment
from apps.stock.services import compute_stock_metrics


class StockAdjustmentSerializer(serializers.ModelSerializer):
    adjusted_by_name = serializers.CharField(source="adjusted_by.name", read_only=True)

    class Meta:
        model = StockAdjustment
        fields = ["id", "delta", "reason", "adjusted_by_name", "created_at"]


class MedicineStockSerializer(serializers.ModelSerializer):
    medicine_id = serializers.IntegerField(source="medicine.id", read_only=True)
    medicine_name = serializers.CharField(source="medicine.medicine_name", read_only=True)
    strength = serializers.CharField(source="medicine.strength", read_only=True)
    medicine_status = serializers.CharField(source="medicine.status", read_only=True)
    patient_id = serializers.IntegerField(source="medicine.patient_id", read_only=True)
    patient_name = serializers.CharField(source="medicine.patient.user.name", read_only=True)
    daily_consumption = serializers.SerializerMethodField()
    estimated_days_remaining = serializers.SerializerMethodField()
    needs_refill = serializers.SerializerMethodField()
    refill_status = serializers.SerializerMethodField()

    class Meta:
        model = MedicineStock
        fields = [
            "id",
            "medicine_id",
            "medicine_name",
            "strength",
            "medicine_status",
            "patient_id",
            "patient_name",
            "quantity_remaining",
            "unit",
            "daily_consumption",
            "estimated_days_remaining",
            "needs_refill",
            "refill_status",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]

    def _metrics(self, obj):
        cache = getattr(obj, "_cached_metrics", None)
        if cache is None:
            cache = compute_stock_metrics(obj)
            obj._cached_metrics = cache
        return cache

    def get_daily_consumption(self, obj):
        return self._metrics(obj)["daily_consumption"]

    def get_estimated_days_remaining(self, obj):
        return self._metrics(obj)["estimated_days_remaining"]

    def get_needs_refill(self, obj):
        return self._metrics(obj)["needs_refill"]

    def get_refill_status(self, obj):
        return self._metrics(obj)["refill_status"]

    def validate_quantity_remaining(self, value):
        if Decimal(value) < 0:
            raise serializers.ValidationError("Remaining quantity cannot be negative.")
        return value
