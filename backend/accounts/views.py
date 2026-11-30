from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import (
    RegisterSerializer, 
    CaregiverProfileSerializer, 
    PatientProfileSerializer, 
    AssignmentCreateSerializer, 
    HealthConditionSerializer, 
    PatientConditionSerializer, 
    AdminUserSerializer,
)
    
from .permissions import IsAdmin, IsCaregiver, IsPatient
from .models import User, CaregiverAssignment, HealthCondition

class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {
                "id": user.id,
                "email": user.email,
                "role": user.role.name,
                "message": "Registration successful.",
            },
            status=status.HTTP_201_CREATED,
        )


class MeView(APIView):
    def get(self, request):
        user = request.user
        return Response(
            {
                "id": user.id,
                "full_name": user.full_name,
                "email": user.email,
                "role": user.role.name,
            }
        )


class MyProfileView(APIView):
    def get_target(self, request):
        role = request.user.role.name
        if role == "patient":
            return request.user.patient_profile, PatientProfileSerializer
        if role == "caregiver":
            return request.user.caregiver_profile, CaregiverProfileSerializer
        return None, None

    def get(self, request):
        profile, serializer_class = self.get_target(request)
        if profile is None:
            return Response({"detail": "Admins have no profile."}, status=404)
        return Response(serializer_class(profile).data)

    def patch(self, request):
        profile, serializer_class = self.get_target(request)
        if profile is None:
            return Response({"detail": "Admins have no profile."}, status=404)
        serializer = serializer_class(profile, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class AdminAssignmentView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request):
        serializer = AssignmentCreateSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        a = serializer.save()
        return Response({"id": a.id, "status": a.status, "message": "Caregiver assigned."}, status=201)


class AdminUserStatusView(APIView):
    permission_classes = [IsAdmin]

    def patch(self, request, user_id):
        try:
            target = User.objects.select_related("role").get(pk=user_id)
        except User.DoesNotExist:
            return Response({"detail": "User not found."}, status=404)

        if "is_active" not in request.data or not isinstance(request.data["is_active"], bool):
            return Response({"detail": "Send is_active as true or false."}, status=400)
        new_value = request.data["is_active"]

        if not new_value:
            if target.id == request.user.id:
                return Response({"detail": "You cannot deactivate yourself."}, status=400)
            others = User.objects.filter(role__name="admin", is_active=True).exclude(pk=target.pk)
            if target.role.name == "admin" and not others.exists():
                return Response({"detail": "Cannot deactivate the last active admin."}, status=400)

        target.is_active = new_value
        target.save(update_fields=["is_active", "updated_at"])
        return Response({"id": target.id, "email": target.email, "is_active": target.is_active})


class MyPatientsView(APIView):
    permission_classes = [IsCaregiver]

    def get(self, request):
        assignments = (
            CaregiverAssignment.objects
            .filter(caregiver_profile=request.user.caregiver_profile, status="active")
            .select_related("patient_profile__user")
        )
        data = [
            {
                "patient_profile_id": a.patient_profile_id,
                "full_name": a.patient_profile.user.full_name,
                "email": a.patient_profile.user.email,
                "date_of_birth": a.patient_profile.date_of_birth,
                "relationship": a.relationship,
                "receives_alerts": a.receives_alerts,
            }
            for a in assignments
        ]
        return Response(data)    


class MyConditionsView(APIView):
    permission_classes = [IsPatient]

    def get(self, request):
        qs = HealthCondition.objects.filter(
            patient_profile=request.user.patient_profile
        ).order_by("-created_at")
        return Response(PatientConditionSerializer(qs, many=True).data)

    def post(self, request):
        profile = request.user.patient_profile
        serializer = PatientConditionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        name = serializer.validated_data["condition_name"]
        if not serializer.validated_data.get("resolved_on") and HealthCondition.objects.filter(
            patient_profile=profile, condition_name__iexact=name, resolved_on__isnull=True
        ).exists():
            return Response({"detail": "You already have this active condition."}, status=400)
        serializer.save(patient_profile=profile)
        return Response(serializer.data, status=201)


class MyConditionDetailView(APIView):
    permission_classes = [IsPatient]

    def patch(self, request, pk):
        try:
            cond = HealthCondition.objects.get(pk=pk, patient_profile=request.user.patient_profile)
        except HealthCondition.DoesNotExist:
            return Response({"detail": "Not found."}, status=404)
        serializer = PatientConditionSerializer(cond, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


def _has_active_assignment(user, patient_profile_id):
    return CaregiverAssignment.objects.filter(
        caregiver_profile=user.caregiver_profile,
        patient_profile_id=patient_profile_id,
        status="active",
    ).exists()


class CaregiverConditionsView(APIView):
    permission_classes = [IsCaregiver]

    def get(self, request, patient_profile_id):
        if not _has_active_assignment(request.user, patient_profile_id):
            return Response({"detail": "Not assigned to this patient."}, status=403)
        qs = HealthCondition.objects.filter(patient_profile_id=patient_profile_id).order_by("-created_at")
        return Response(HealthConditionSerializer(qs, many=True).data)


class CaregiverConditionDetailView(APIView):
    permission_classes = [IsCaregiver]

    def patch(self, request, patient_profile_id, pk):
        if not _has_active_assignment(request.user, patient_profile_id):
            return Response({"detail": "Not assigned to this patient."}, status=403)
        try:
            cond = HealthCondition.objects.get(pk=pk, patient_profile_id=patient_profile_id)
        except HealthCondition.DoesNotExist:
            return Response({"detail": "Not found."}, status=404)
        serializer = HealthConditionSerializer(cond, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        extra = {}
        if "notes" in request.data:
            extra = {"notes_updated_by": request.user, "notes_updated_at": timezone.now()}
        serializer.save(**extra)
        return Response(serializer.data)


class AdminUserListView(APIView):
    permission_classes = [IsAdmin]

    def get(self, request):
        qs = User.objects.select_related("role").order_by("id")
        role = request.query_params.get("role")
        if role:
            qs = qs.filter(role__name=role)
        return Response(AdminUserSerializer(qs, many=True).data)


