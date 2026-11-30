from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPatient
from apps.medicines.models import Medicine
from apps.medicines.serializers import MedicineSerializer
from apps.patients.views import get_or_create_patient_profile
from apps.schedules.models import MedicationSchedule
from apps.schedules.serializers import MedicationScheduleSerializer


class MedicineListCreateView(generics.ListCreateAPIView):
    """List or create medicines belonging to the logged-in patient."""

    permission_classes = [IsPatient]
    serializer_class = MedicineSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        queryset = Medicine.objects.filter(patient=profile).select_related("stock")
        status_filter = self.request.query_params.get("status")
        if status_filter:
            queryset = queryset.filter(status=status_filter)
        return queryset

    def perform_create(self, serializer):
        profile = get_or_create_patient_profile(self.request.user)
        serializer.save(patient=profile)


class MedicineDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Retrieve, update, or deactivate a patient's medicine."""

    permission_classes = [IsPatient]
    serializer_class = MedicineSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        return Medicine.objects.filter(patient=profile).select_related("stock")

    def destroy(self, request, *args, **kwargs):
        medicine = self.get_object()
        medicine.status = Medicine.DISCONTINUED
        medicine.save(update_fields=["status", "updated_at"])
        return Response(MedicineSerializer(medicine).data, status=status.HTTP_200_OK)


class MedicineSchedulesView(APIView):
    """Return all medication schedules associated with a specific medicine."""

    permission_classes = [IsPatient]

    def get(self, request, pk: int):
        profile = get_or_create_patient_profile(request.user)
        medicine = generics.get_object_or_404(Medicine, pk=pk, patient=profile)
        schedules = MedicationSchedule.objects.filter(medicine=medicine).order_by("scheduled_time")
        return Response(MedicationScheduleSerializer(schedules, many=True).data)
