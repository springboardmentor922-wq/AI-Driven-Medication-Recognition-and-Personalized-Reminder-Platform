from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdminRole, IsCaregiver
from apps.caregivers.models import CaregiverAssignment, CaregiverProfile
from apps.caregivers.serializers import (
    CaregiverAssignedPatientSerializer,
    CaregiverAssignmentSerializer,
    CaregiverProfileSerializer,
)
from apps.notifications.services import create_notification
from apps.patients.models import PatientProfile


def get_or_create_caregiver_profile(user) -> CaregiverProfile:
    profile, _ = CaregiverProfile.objects.get_or_create(user=user)
    return profile


def get_assigned_patient_ids(caregiver_profile: CaregiverProfile) -> list[int]:
    return list(
        CaregiverAssignment.objects.filter(
            caregiver=caregiver_profile,
            status=CaregiverAssignment.ACTIVE,
        ).values_list("patient_id", flat=True)
    )


def ensure_caregiver_assigned(caregiver_profile: CaregiverProfile, patient_id: int) -> PatientProfile:
    is_assigned = CaregiverAssignment.objects.filter(
        caregiver=caregiver_profile,
        patient_id=patient_id,
        status=CaregiverAssignment.ACTIVE,
    ).exists()
    if not is_assigned:
        raise PermissionDenied("You are not assigned to this patient.")
    return get_object_or_404(PatientProfile, id=patient_id)


class CaregiverProfileView(APIView):
    """Retrieve or update the logged-in caregiver's profile."""

    permission_classes = [IsCaregiver]

    def get(self, request):
        profile = get_or_create_caregiver_profile(request.user)
        return Response(CaregiverProfileSerializer(profile).data)

    def put(self, request):
        profile = get_or_create_caregiver_profile(request.user)
        serializer = CaregiverProfileSerializer(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def patch(self, request):
        return self.put(request)


class CaregiverAssignedPatientsView(generics.ListAPIView):
    """List only patients actively assigned to the logged-in caregiver."""

    permission_classes = [IsCaregiver]
    serializer_class = CaregiverAssignedPatientSerializer

    def get_queryset(self):
        profile = get_or_create_caregiver_profile(self.request.user)
        patient_ids = get_assigned_patient_ids(profile)
        return (
            PatientProfile.objects.filter(id__in=patient_ids)
            .select_related("user")
            .prefetch_related("health_conditions", "medicines")
            .order_by("user__name")
        )


class CaregiverAssignedPatientDetailView(APIView):
    """Retrieve permitted profile, conditions, medicines, stock, and adherence for an assigned patient."""

    permission_classes = [IsCaregiver]

    def get(self, request, patient_id: int):
        caregiver_profile = get_or_create_caregiver_profile(request.user)
        patient = ensure_caregiver_assigned(caregiver_profile, patient_id)
        data = CaregiverAssignedPatientSerializer(patient).data
        return Response(data)


class AdminPatientListView(APIView):
    """Admin-only list of patients for caregiver assignment management."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        patients = PatientProfile.objects.select_related("user").order_by("user__name")
        return Response(
            [
                {
                    "id": p.id,
                    "user_id": p.user_id,
                    "name": p.user.name,
                    "email": p.user.email,
                    "contact_number": p.contact_number,
                    "date_of_birth": p.date_of_birth,
                }
                for p in patients
            ]
        )


class AdminCaregiverListView(APIView):
    """Admin-only list of caregivers for assignment management."""

    permission_classes = [IsAdminRole]

    def get(self, request):
        caregivers = CaregiverProfile.objects.select_related("user").order_by("user__name")
        return Response(
            [
                {
                    "id": c.id,
                    "user_id": c.user_id,
                    "name": c.user.name,
                    "email": c.user.email,
                    "contact_number": c.contact_number,
                }
                for c in caregivers
            ]
        )


class AdminAssignmentListCreateView(generics.ListCreateAPIView):
    """Admin-only list and create caregiver-patient assignments."""

    permission_classes = [IsAdminRole]
    serializer_class = CaregiverAssignmentSerializer
    queryset = CaregiverAssignment.objects.select_related("caregiver__user", "patient__user").all()

    def create(self, request, *args, **kwargs):
        caregiver_id = request.data.get("caregiver")
        patient_id = request.data.get("patient")
        if not caregiver_id or not patient_id:
            return Response(
                {"detail": "Both caregiver and patient IDs are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        existing = CaregiverAssignment.objects.filter(caregiver_id=caregiver_id, patient_id=patient_id).first()
        if existing:
            existing.status = CaregiverAssignment.ACTIVE
            existing.save(update_fields=["status"])
            assignment = existing
            created = False
        else:
            serializer = self.get_serializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            assignment = serializer.save()
            created = True

        create_notification(
            user=assignment.caregiver.user,
            notification_type="assignment_update",
            message=f"You have been assigned to monitor patient {assignment.patient.user.name}.",
            related_url="/caregiver/patients",
        )
        create_notification(
            user=assignment.patient.user,
            notification_type="assignment_update",
            message=f"Caregiver {assignment.caregiver.user.name} is now connected to your care plan.",
            related_url="/patient/profile",
        )

        return Response(
            CaregiverAssignmentSerializer(assignment).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class AdminAssignmentDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Admin-only update/remove caregiver-patient assignments."""

    permission_classes = [IsAdminRole]
    serializer_class = CaregiverAssignmentSerializer
    queryset = CaregiverAssignment.objects.select_related("caregiver__user", "patient__user").all()
