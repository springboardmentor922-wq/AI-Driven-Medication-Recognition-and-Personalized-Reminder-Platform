from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPatient
from apps.patients.models import HealthCondition, PatientProfile
from apps.patients.serializers import HealthConditionSerializer, PatientProfileSerializer


def get_or_create_patient_profile(user) -> PatientProfile:
    profile, _ = PatientProfile.objects.get_or_create(user=user)
    return profile


class PatientProfileView(APIView):
    """Retrieve or update the logged-in patient's profile."""

    permission_classes = [IsPatient]

    def get(self, request):
        profile = get_or_create_patient_profile(request.user)
        return Response(PatientProfileSerializer(profile).data)

    def put(self, request):
        profile = get_or_create_patient_profile(request.user)
        serializer = PatientProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def patch(self, request):
        return self.put(request)


class PatientHealthConditionListCreateView(generics.ListCreateAPIView):
    """List or create health conditions for the logged-in patient."""

    permission_classes = [IsPatient]
    serializer_class = HealthConditionSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        return HealthCondition.objects.filter(patient=profile)

    def perform_create(self, serializer):
        profile = get_or_create_patient_profile(self.request.user)
        serializer.save(patient=profile)


class PatientHealthConditionDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Update or delete a health condition belonging to the logged-in patient."""

    permission_classes = [IsPatient]
    serializer_class = HealthConditionSerializer

    def get_queryset(self):
        profile = get_or_create_patient_profile(self.request.user)
        return HealthCondition.objects.filter(patient=profile)
