from rest_framework import serializers

from apps.medicines.models import Medicine
from apps.stock.models import MedicineStock


class MedicineSummarySerializer(serializers.ModelSerializer):
    """Lightweight medicine summary used in caregiver patient views."""

    class Meta:
        model = Medicine
        fields = [
            "id",
            "medicine_name",
            "strength",
            "dosage_instructions",
            "purpose",
            "status",
            "is_verified_info",
            "start_date",
            "end_date",
        ]


class MedicineSerializer(serializers.ModelSerializer):
    initial_stock = serializers.DecimalField(
        max_digits=8,
        decimal_places=2,
        required=False,
        write_only=True,
        min_value=0,
    )
    stock_unit = serializers.CharField(max_length=32, required=False, write_only=True, default="tablets")
    quantity_remaining = serializers.SerializerMethodField()
    unit = serializers.SerializerMethodField()
    schedule_count = serializers.SerializerMethodField()

    class Meta:
        model = Medicine
        fields = [
            "id",
            "patient",
            "medicine_name",
            "strength",
            "dosage_instructions",
            "purpose",
            "composition",
            "prescribing_info",
            "notes",
            "is_verified_info",
            "start_date",
            "end_date",
            "status",
            "initial_stock",
            "stock_unit",
            "quantity_remaining",
            "unit",
            "schedule_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "patient", "created_at", "updated_at"]

    def get_quantity_remaining(self, obj):
        stock = getattr(obj, "stock", None)
        return float(stock.quantity_remaining) if stock else 0.0

    def get_unit(self, obj):
        stock = getattr(obj, "stock", None)
        return stock.unit if stock else "tablets"

    def get_schedule_count(self, obj):
        return obj.schedules.filter(is_active=True).count()

    def create(self, validated_data):
        initial_stock = validated_data.pop("initial_stock", None)
        stock_unit = validated_data.pop("stock_unit", "tablets")
        medicine = super().create(validated_data)
        MedicineStock.objects.get_or_create(
            medicine=medicine,
            defaults={
                "quantity_remaining": initial_stock if initial_stock is not None else 0,
                "unit": stock_unit or "tablets",
            },
        )
        return medicine
