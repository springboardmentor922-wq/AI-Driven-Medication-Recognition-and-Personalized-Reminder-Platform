from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import RegisterSerializer, CaregiverProfileSerializer, PatientProfileSerializer, AssignmentCreateSerializer

from .permissions import IsAdmin, IsCaregiver, IsPatient
from .models import User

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