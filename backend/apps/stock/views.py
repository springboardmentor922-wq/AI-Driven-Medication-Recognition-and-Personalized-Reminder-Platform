from decimal import Decimal
from django.db import transaction
from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsCaregiver, IsPatient
from apps.caregivers.views import get_assigned_patient_ids, get_or_create_caregiver_profile
from apps.medicines.models import Medicine
from apps.patients.views import get_or_create_patient_profile
from apps.stock.models import MedicineStock, StockAdjustment
from apps.stock.serializers import MedicineStockSerializer
from apps.stock.services import notify_if_low_stock


def _ensure_stock_records_for_patient(patient):
    for med in Medicine.objects.filter(patient=patient):
        MedicineStock.objects.get_or_create(
            medicine=med,
            defaults={"quantity_remaining": Decimal("0"), "unit": "tablets"},
        )


class PatientStockListView(generics.ListAPIView):
    """List stock levels and refill status for the logged-in patient's medicines."""

    permission_classes = [IsPatient]
    serializer_class = MedicineStockSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        _ensure_stock_records_for_patient(profile)
        return (
            MedicineStock.objects.filter(medicine__patient=profile)
            .select_related("medicine", "medicine__patient__user")
            .prefetch_related("medicine__schedules")
            .order_by("medicine__medicine_name")
        )


class PatientStockUpdateView(APIView):
    """Manually adjust or refill stock for one of the patient's medicines."""

    permission_classes = [IsPatient]

    @transaction.atomic
    def patch(self, request, pk: int):
        profile = get_or_create_patient_profile(request.user)
        stock = generics.get_object_or_404(MedicineStock, pk=pk, medicine__patient=profile)
        old_qty = Decimal(stock.quantity_remaining)

        add_quantity = request.data.get("add_quantity")
        reason = request.data.get("reason", "Manual stock update")
        data = dict(request.data)

        if add_quantity is not None:
            try:
                delta_val = Decimal(str(add_quantity))
            except Exception:
                return Response({"detail": "Invalid add_quantity value."}, status=status.HTTP_400_BAD_REQUEST)
            if delta_val < 0 and old_qty + delta_val < 0:
                return Response({"detail": "Stock cannot go below zero."}, status=status.HTTP_400_BAD_REQUEST)
            data["quantity_remaining"] = old_qty + delta_val

        serializer = MedicineStockSerializer(stock, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated_stock = serializer.save()

        delta = Decimal(updated_stock.quantity_remaining) - old_qty
        if delta != 0:
            StockAdjustment.objects.create(
                stock=updated_stock,
                delta=delta,
                reason=reason,
                adjusted_by=request.user,
            )
        notify_if_low_stock(updated_stock)
        return Response(MedicineStockSerializer(updated_stock).data, status=status.HTTP_200_OK)

    def put(self, request, pk: int):
        return self.patch(request, pk)


class CaregiverStockListView(generics.ListAPIView):
    """List stock records and refill alerts for all patients assigned to the caregiver."""

    permission_classes = [IsCaregiver]
    serializer_class = MedicineStockSerializer

    def get_queryset(self):
        caregiver = get_or_create_caregiver_profile(self.request.user)
        patient_ids = get_assigned_patient_ids(caregiver)
        qs = (
            MedicineStock.objects.filter(medicine__patient_id__in=patient_ids, medicine__status="active")
            .select_related("medicine", "medicine__patient__user")
            .prefetch_related("medicine__schedules")
            .order_by("medicine__patient__user__name", "medicine__medicine_name")
        )
        patient_filter = self.request.query_params.get("patient_id")
        if patient_filter:
            qs = qs.filter(medicine__patient_id=patient_filter)
        return qs
