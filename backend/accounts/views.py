from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import RegisterSerializer, CaregiverProfileSerializer, PatientProfileSerializer

from .permissions import IsAdmin, IsCaregiver, IsPatient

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