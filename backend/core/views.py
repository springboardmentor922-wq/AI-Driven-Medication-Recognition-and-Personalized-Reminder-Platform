from datetime import timedelta
from django.contrib.auth.models import User
from django.utils import timezone
from rest_framework import generics,viewsets
from rest_framework.decorators import api_view
from rest_framework.permissions import AllowAny,IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import status
from django.db import models
from django.db.models import Count,Q
from django.core import signing
from django.contrib.auth import get_user_model
from django.db import transaction
from .refill_service import get_user_refill_predictions
import secrets
from urllib.parse import urlencode
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
from rest_framework_simplejwt.tokens import RefreshToken
from django.http import HttpResponseRedirect
from django.shortcuts import get_object_or_404
from .permissions import IsAdminUser
from google.auth.exceptions import RefreshError
from .models import AdminInvitation
from rest_framework.exceptions import APIException
from django.core.mail import send_mail
from .models import (
    GoogleCalendarConnection,
    GoogleCalendarEvent,
)
from django.contrib.auth.hashers import make_password, check_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from .models import PasswordResetOTP
from .google_calendar_service import (
    get_google_authorization_url,
    exchange_google_authorization_code,
    encrypt_refresh_token,
    sync_schedule_to_google_calendar,
    delete_google_calendar_event,
    get_calendar_service,
)
import logging

logger = logging.getLogger(__name__)
from google.genai.errors import APIError
from PIL import Image, UnidentifiedImageError
from .notification_service import notify_dose_status_change
from .ocr_service import (
    extract_handwritten_text,
    generate_medicine_information,
    OCRConfigurationError,
)


import os
import shutil
from io import BytesIO
from django.conf import settings
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import status
from .models import (
    Medicine,
    StockTransaction,
    DosageSchedule,
    ScheduledDose,
    HealthCondition,
    CaregiverAssignment,
    DeviceToken,
    NotificationEvent,
    PatientProfile,
    PlatformActivityLog,
    PlatformNotificationSettings,
    PlatformSettings,
)
from .services import generate_doses_for_date
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework.exceptions import PermissionDenied
from django.core.exceptions import ObjectDoesNotExist
from django.shortcuts import get_object_or_404
from rest_framework import status
from .serializers import (
    RegisterSerializer,
    EmailTokenObtainPairSerializer,
    MedicineSerializer,
    DosageScheduleSerializer,
    ScheduledDoseSerializer,
    PatientProfileSerializer,
    CaregiverProfileSerializer,
    HealthConditionSerializer,
    CaregiverRequestSerializer,
    CaregiverAssignmentSerializer,
    DeviceTokenSerializer,
    NotificationEventSerializer,
    AdminUserSerializer,
    AdminUserStatusSerializer,
    AdminCaregiverAssignmentSerializer,
    PlatformActivityLogSerializer,
    PlatformNotificationSettingsSerializer,
    PlatformSettingsSerializer,
)
AdminUser = get_user_model()

class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]

    def perform_create(self, serializer):
        user = serializer.save()

        role = user.user_profile.role.name

        log_admin_activity(
            actor=user,
            action=f"{role}_registered",
            description=f"{role.capitalize()} account registered successfully.",
            target_user=user,
            metadata={
                "role": role,
            },
        )
class EmailTokenObtainPairView(TokenObtainPairView):
    serializer_class = EmailTokenObtainPairSerializer

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)

        if response.status_code == status.HTTP_200_OK:
            email = request.data.get("email", "").strip().lower()

            user = User.objects.filter(
                email__iexact=email
            ).select_related("user_profile__role").first()

            if user:
                try:
                    role = user.user_profile.role.name
                except ObjectDoesNotExist:
                    role = "unknown"

                log_platform_activity(
                    actor=user,
                    action="user_login",
                    description=(
                        f"{role.capitalize()} {user.username} "
                        "signed in successfully."
                    ),
                    target_user=user,
                    metadata={
                        "role": role,
                        "login_method": "email",
                    },
                )

        return response

# =====================================================
# GOOGLE SIGN-IN API
# =====================================================

class GoogleSignInView(APIView):

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):

        credential = request.data.get("credential")

        if not credential:
            return Response(
                {"detail": "Google credential is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            # Verify the Google ID token with Google's public keys.
            google_user = id_token.verify_oauth2_token(
                credential,
                google_requests.Request(),
                settings.GOOGLE_AUTH_CLIENT_ID
            )

            # Only accept verified Google email addresses.
            email = google_user.get("email", "").strip().lower()

            if not email or not google_user.get("email_verified"):
                return Response(
                    {"detail": "Google email is not verified."},
                    status=status.HTTP_401_UNAUTHORIZED
                )

            # Authenticate an existing PillSync account only.
            
            # Find an existing PillSync account using the verified Google email.
            user = User.objects.filter(email__iexact=email).first()

            # Automatically create a patient account for a new Google user.
            if not user:
                google_name = (
                    google_user.get("name")
                    or " ".join(filter(None, [
                        google_user.get("given_name"),
                        google_user.get("family_name"),
                    ]))
                    or email.split("@")[0]
                ).strip()

                # Generate a random password; Google will be the login method.
                generated_password = secrets.token_urlsafe(32)

                serializer = RegisterSerializer(
                    data={
                        "name": google_name,
                        "email": email,
                        "password": generated_password,
                        "role": "patient",
                    }
                )

                if not serializer.is_valid():
                    return Response(
                        {
                            "detail": "Google account registration could not be completed.",
                            "errors": serializer.errors,
                        },
                        status=status.HTTP_400_BAD_REQUEST
                    )

                user = serializer.save()

                # Prevent login using the randomly generated password.
                user.set_unusable_password()
                user.save(update_fields=["password"])


            if not user.is_active:
                return Response(
                    {"detail": "This PillSync account is inactive."},
                    status=status.HTTP_403_FORBIDDEN
                )

            # Preserve the existing PillSync role.
            try:
                role = user.user_profile.role.name
            except ObjectDoesNotExist:
                return Response(
                    {
                        "detail": (
                            "User role is not configured. "
                            "Please contact the administrator."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            if role not in ("patient", "caregiver"):
                return Response(
                    {"detail": "This account cannot use Google Sign-In."},
                    status=status.HTTP_403_FORBIDDEN
                )

            # Issue normal PillSync JWT tokens.
            refresh = RefreshToken.for_user(user)

            log_platform_activity(
                actor=user,
                action="user_login",
                description=(
                    f"{role.capitalize()} {user.username} "
                    "signed in successfully using Google."
                ),
                target_user=user,
                metadata={
                    "role": role,
                    "login_method": "google",
                },
            )

            return Response({
                "refresh": str(refresh),
                "access": str(refresh.access_token),
                "user": {
                    "id": user.id,
                    "name": (
                        user.get_full_name().strip()
                        or user.username
                    ),
                    "email": user.email,
                    "role": role,
                }
            }, status=status.HTTP_200_OK)

        except ValueError as exc:
            logger.warning(
                "Google ID token verification failed: %s",
                str(exc)
            )

            return Response(
                {"detail": "Invalid or expired Google credential."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        except Exception:
            logger.exception("Google Sign-In failed.")

            return Response(
                {
                    "detail": (
                        "Unable to authenticate with Google. "
                        "Please try again."
                    )
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class MedicineViewSet(viewsets.ModelViewSet):

    serializer_class = MedicineSerializer

    def get_queryset(self):
        if self.request.user.user_profile.role.name != "patient":
            return Medicine.objects.none()

        return Medicine.objects.filter(
            owner=self.request.user
        ).order_by("-created_at")

    def perform_create(self, serializer):
        if self.request.user.user_profile.role.name != "patient":
            raise PermissionDenied(
                "Only patients can manage their medicines."
            )

        medicine = serializer.save(owner=self.request.user)

        log_platform_activity(
            actor=self.request.user,
            action=(
    "medicine_imported_from_scan"
    if self.request.data.get("source") == "scan_import"
    else "medicine_created"
),
            description=(
                f"Patient {self.request.user.username} "
                f"added medicine {medicine.name}."
            ),
            target_user=self.request.user,
            metadata={
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                "strength": medicine.strength,
                "form": medicine.form,
                "stock_quantity": medicine.stock_quantity,
            },
        )

    def perform_update(self, serializer):
        medicine = self.get_object()

        old_values = {
            "name": medicine.name,
            "strength": medicine.strength,
            "form": medicine.form,
            "stock_quantity": medicine.stock_quantity,
            "is_active": medicine.is_active,
        }

        medicine = serializer.save()

        new_values = {
            "name": medicine.name,
            "strength": medicine.strength,
            "form": medicine.form,
            "stock_quantity": medicine.stock_quantity,
            "is_active": medicine.is_active,
        }

        changes = {
            field: {
                "old": old_values[field],
                "new": new_values[field],
            }
            for field in old_values
            if old_values[field] != new_values[field]
        }

        if changes:
            log_platform_activity(
                actor=self.request.user,
                action="medicine_updated",
                description=(
                    f"Patient {self.request.user.username} "
                    f"updated medicine {medicine.name}."
                ),
                target_user=self.request.user,
                metadata={
                    "medicine_id": medicine.id,
                    "medicine_name": medicine.name,
                    "changes": changes,
                },
            )

    def perform_destroy(self, instance):
        medicine_id = instance.id
        medicine_name = instance.name

        log_platform_activity(
            actor=self.request.user,
            action="medicine_deleted",
            description=(
                f"Patient {self.request.user.username} "
                f"deleted medicine {medicine_name}."
            ),
            target_user=self.request.user,
            metadata={
                "medicine_id": medicine_id,
                "medicine_name": medicine_name,
            },
        )

        instance.delete()



class ScheduleViewSet(viewsets.ModelViewSet):

    serializer_class = DosageScheduleSerializer

    def get_queryset(self):
        return DosageSchedule.objects.filter(
            medicine__owner=self.request.user
        ).select_related("medicine")

    def perform_create(self, serializer):
        schedule = serializer.save()

        medicine = schedule.medicine

        log_platform_activity(
            actor=self.request.user,
            action="dosage_schedule_created",
            description=(
                f"Patient {self.request.user.username} "
                f"created a dosage schedule for {medicine.name}."
            ),
            target_user=medicine.owner,
            metadata={
                "schedule_id": schedule.id,
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                "times": schedule.times,
                "quantity_per_dose": schedule.quantity_per_dose,
                "start_date": str(schedule.start_date),
                "end_date": (
                    str(schedule.end_date)
                    if schedule.end_date else None
                ),
            },
        )

    def perform_update(self, serializer):
        schedule = self.get_object()

        old_values = {
            "medicine_id": schedule.medicine_id,
            "times": schedule.times,
            "quantity_per_dose": schedule.quantity_per_dose,
            "start_date": str(schedule.start_date),
            "end_date": (
                str(schedule.end_date)
                if schedule.end_date else None
            ),
            "is_active": schedule.is_active,
        }

        schedule = serializer.save()
        medicine = schedule.medicine

        new_values = {
            "medicine_id": schedule.medicine_id,
            "times": schedule.times,
            "quantity_per_dose": schedule.quantity_per_dose,
            "start_date": str(schedule.start_date),
            "end_date": (
                str(schedule.end_date)
                if schedule.end_date else None
            ),
            "is_active": schedule.is_active,
        }

        changes = {
            field: {
                "old": old_values[field],
                "new": new_values[field],
            }
            for field in old_values
            if old_values[field] != new_values[field]
        }

        if changes:
            log_platform_activity(
                actor=self.request.user,
                action="dosage_schedule_updated",
                description=(
                    f"Patient {self.request.user.username} "
                    f"updated the dosage schedule for {medicine.name}."
                ),
                target_user=medicine.owner,
                metadata={
                    "schedule_id": schedule.id,
                    "medicine_id": medicine.id,
                    "medicine_name": medicine.name,
                    "changes": changes,
                },
            )

    def perform_destroy(self, instance):
        schedule_id = instance.id
        medicine = instance.medicine

        log_platform_activity(
            actor=self.request.user,
            action="dosage_schedule_deleted",
            description=(
                f"Patient {self.request.user.username} "
                f"deleted the dosage schedule for {medicine.name}."
            ),
            target_user=medicine.owner,
            metadata={
                "schedule_id": schedule_id,
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
            },
        )

        instance.delete()


class TodayDosesView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request):
        today=timezone.localdate()
        generate_doses_for_date(today)
        qs=ScheduledDose.objects.filter(schedule__medicine__owner=request.user,due_at__date=today).select_related("schedule__medicine")
        return Response(ScheduledDoseSerializer(qs,many=True).data)



class DoseLogView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):

        with transaction.atomic():

            # Lock the dose so concurrent requests cannot process it twice.
            dose = (
                ScheduledDose.objects
                .select_for_update()
                .filter(
                    pk=pk,
                    schedule__medicine__owner=request.user
                )
                .first()
            )

            if not dose:
                return Response(
                    {"detail": "Dose not found."},
                    status=status.HTTP_404_NOT_FOUND
                )

            new_status = request.data.get("status")

            if new_status not in ("taken", "skipped"):
                return Response(
                    {"detail": "Status must be taken or skipped."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if dose.status != "pending":
                return Response(
                    {"detail": "Dose already recorded."},
                    status=status.HTTP_409_CONFLICT
                )

            # Stock is deducted only for a taken dose.
            if new_status == "taken":

                medicine = (
                    Medicine.objects
                    .select_for_update()
                    .get(pk=dose.schedule.medicine_id)
                )

                quantity = dose.schedule.quantity_per_dose

                if quantity <= 0:
                    return Response(
                        {"detail": "Invalid quantity per dose. Please check the dosage schedule."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if medicine.stock_quantity < quantity:
                    return Response(
                        {
                            "detail": "Insufficient medicine stock.",
                            "available_stock": medicine.stock_quantity,
                            "required_quantity": quantity
                        },
                        status=status.HTTP_409_CONFLICT
                    )

                stock_before = medicine.stock_quantity
                stock_after = stock_before - quantity

                # Update medicine stock.
                medicine.stock_quantity = stock_after
                medicine.save(update_fields=["stock_quantity"])

                # Record the consumption in stock history.
                StockTransaction.objects.create(
                    medicine=medicine,
                    transaction_type="consumption",
                    quantity=quantity,
                    stock_before=stock_before,
                    stock_after=stock_after,
                    related_dose=dose,
                    created_by=request.user,
                    notes=f"Stock deducted for dose ID {dose.pk}."
                )

            
            # Record the dose status.
            dose.status = new_status
            dose.logged_at = timezone.now()
            dose.save(update_fields=["status", "logged_at"])

            medicine = dose.schedule.medicine

            # Record the dose activity.
            log_platform_activity(
                actor=request.user,
                action=(
                    "medicine_dose_taken"
                    if new_status == "taken"
                    else "medicine_dose_skipped"
                ),
                description=(
                    f"Patient {request.user.username} "
                    f"{'took' if new_status == 'taken' else 'skipped'} "
                    f"the scheduled dose of {medicine.name}."
                ),
                target_user=request.user,
                metadata={
                    "dose_id": dose.id,
                    "schedule_id": dose.schedule_id,
                    "medicine_id": medicine.id,
                    "medicine_name": medicine.name,
                    "status": new_status,
                    "due_at": dose.due_at.isoformat(),
                    "stock_quantity": medicine.stock_quantity,
                },
            )

            # Preserve the existing patient/caregiver notification flow.
            # The current notification helper accepts only the dose argument.
            notify_dose_status_change(dose=dose)


        return Response(
            ScheduledDoseSerializer(dose).data,
            status=status.HTTP_200_OK
        )



class AdherenceView(APIView):
    permission_classes=[IsAuthenticated]
    def get(self,request):
        qs=ScheduledDose.objects.filter(schedule__medicine__owner=request.user,due_at__lte=timezone.now())
        total=qs.count()
        taken=qs.filter(status="taken").count()
        skipped=qs.filter(status="skipped").count()
        pending=qs.filter(status="pending").count()
        return Response({"eligible_doses":total,"taken":taken,"skipped":skipped,"pending":pending,"adherence_percent":round(taken/total*100,1) if total else 0})




class OCRExtractView(APIView):
    permission_classes = [IsAuthenticated]
    
    MAX_IMAGE_SIZE = 5 * 1024 * 1024

    def post(self, request):

        uploaded = request.FILES.get("image")

        if not uploaded:
            return Response(
                {
                    "detail": (
                        "Upload a prescription image "
                        "in the 'image' field."
                    )
                },
                status=400,
            )

        if uploaded.size > self.MAX_IMAGE_SIZE:
            return Response(
                {
                    "detail": "Image size must not exceed 5 MB."
                },
                status=400,
            )

        try:
            image_bytes = uploaded.read()

            # Validate the uploaded image.
            with Image.open(BytesIO(image_bytes)) as image:

                if image.format not in ("JPEG", "PNG", "WEBP"):
                    return Response(
                        {
                            "detail": (
                                "Only JPG, PNG and WEBP "
                                "images are supported."
                            )
                        },
                        status=400,
                    )

                image.verify()

            # Extract handwriting using Gemini.
            result = extract_handwritten_text(image_bytes)
            log_platform_activity(
    actor=request.user,
    action="prescription_scan_processed",
    description=(
        f"Patient {request.user.username} "
        "uploaded a prescription for AI text extraction."
    ),
    target_user=request.user,
    metadata={
        "file_format": uploaded.content_type,
        "file_size_bytes": uploaded.size,
        "extraction_status": (
            "success"
            if result.get("extracted_text")
            else "no_readable_text"
        ),
    },
)

            if not result["extracted_text"]:

                return Response(
                    {
                        **result,
                        "warning": (
                            "No readable text was detected. "
                            "Try a clearer, well-lit prescription image."
                        ),
                    },
                    status=200,
                )

            return Response(
                {
                    **result,
                    "warning": (
                        "AI extraction may contain errors. "
                        "Verify every medicine name, strength "
                        "and instruction manually. "
                        "No medicine has been saved."
                    ),
                },
                status=200,
            )

        except (UnidentifiedImageError, OSError):
            return Response(
                {
                    "detail": (
                        "The uploaded file is not a valid "
                        "readable image."
                    )
                },
                status=400,
            )

        except OCRConfigurationError:
            logger.exception("Gemini OCR configuration error.")
            log_platform_activity(
    actor=request.user,
    action="prescription_ocr_failed",
    description="Prescription OCR failed because the service is not configured.",
    target_user=request.user,
    metadata={
        "failure_category": "configuration_error",
    },
)

            return Response(
                {
                    "detail": (
                        "OCR service is not configured correctly."
                    )
                },
                status=503,
            )

        except APIError as exc:
            error_code = getattr(exc, "code", None)

            logger.exception("Gemini OCR API request failed.")
            log_platform_activity(
    actor=request.user,
    action="prescription_ocr_failed",
    description=(
        f"AI prescription text extraction failed "
        f"for patient {request.user.username}."
    ),
    target_user=request.user,
    metadata={
        "failure_category": "ai_service_error",
        "error_code": getattr(exc, "code", None),
    },
)

            if error_code in (429, 500, 502, 503, 504):
                return Response(
                    {
                        "detail": (
                            "The AI handwriting service is temporarily busy. "
                            "Please wait 30 seconds and try again."
                        )
                    },
                    status=503,
                )

            return Response(
                {
                    "detail": (
                        "The AI handwriting service encountered an API error."
                    )
                },
                status=502,
            )

        except Exception:
            logger.exception("Unexpected OCR processing error.")
            log_platform_activity(
    actor=request.user,
    action="prescription_ocr_failed",
    description="An unexpected prescription OCR processing error occurred.",
    target_user=request.user,
    metadata={
        "failure_category": "unexpected_error",
    },
)

            return Response(
                {
                    "detail": (
                        "An unexpected OCR processing error occurred."
                    )
                },
                status=500,
            )

class MedicineInformationView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):

        # Accept medicine details from the frontend.
        name = request.data.get("name", "")
        strength = request.data.get("strength", "")
        form = request.data.get("form", "")

        if not isinstance(name, str) or not name.strip():
            return Response(
                {"detail": "Medicine name is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not isinstance(strength, str) or not isinstance(form, str):
            return Response(
                {"detail": "Strength and formulation must be text."},
                status=status.HTTP_400_BAD_REQUEST
            )

        medicine = {
            "name": name.strip()[:150],
            "strength": strength.strip()[:100],
            "form": form.strip()[:50],
        }

        try:
            result = generate_medicine_information(medicine)

            log_platform_activity(
                actor=request.user,
                action="medicine_information_generated",
                description=(
                    f"Patient {request.user.username} "
                    "generated AI medicine information."
                ),
                target_user=request.user,
                metadata={
                    "operation": "medicine_information_generation",
                },
            )

            return Response(
                result,
                status=status.HTTP_200_OK
            )

        except OCRConfigurationError:
            logger.exception(
                "Gemini medicine information configuration error."
            )

            return Response(
                {"detail": "Medicine information service is not configured correctly."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        except APIError as exc:
            logger.exception(
                "Gemini medicine information API request failed."
            )

            error_code = getattr(exc, "code", None)

            if error_code in (429, 500, 502, 503, 504):
                return Response(
                    {"detail": "Medicine information service is temporarily busy. Please try again shortly."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE
                )

            return Response(
                {"detail": "Unable to retrieve medicine information."},
                status=status.HTTP_502_BAD_GATEWAY
            )

        except ValueError as exc:
            logger.warning(
                "Medicine information response validation failed: %s",
                str(exc)
            )

            return Response(
                {"detail": "Unable to generate reliable medicine information. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY
            )

        except Exception:
            logger.exception(
                "Unexpected medicine information processing error."
            )

            return Response(
                {"detail": "An unexpected error occurred while retrieving medicine information."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


# =====================================================
# CURRENT USER PROFILE API
# =====================================================

class MyProfileView(APIView):

    permission_classes = [IsAuthenticated]

    def get_profile(self, request):

        try:
            role = request.user.user_profile.role.name

            if role == "patient":
                return (
                    request.user.patient_profile,
                    PatientProfileSerializer
                )

            elif role == "caregiver":
                return (
                    request.user.caregiver_profile,
                    CaregiverProfileSerializer
                )

            return None, None

        except ObjectDoesNotExist:
            return None, None

    def get(self, request):

        role = request.user.user_profile.role.name

        if role == "admin":
            return Response({
                "role": "admin",
                "first_name": request.user.first_name,
                "last_name": request.user.last_name,
                "email": request.user.email,
            })

        instance, serializer_class = self.get_profile(request)

        if instance is None:
            return Response(
                {"detail": "Profile not found."},
                status=404
            )

        serializer = serializer_class(instance)

        return Response({
            "role": role,
            "profile": serializer.data
        })

    def patch(self, request):

        instance, serializer_class = self.get_profile(request)

        if instance is None:
            return Response(
                {
                    "detail": (
                        "Profile not found or profile editing is unavailable."
                    )
                },
                status=404
            )

        serializer = serializer_class(
            instance,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)

        # Capture only the names of fields being changed.
        changed_fields = []

        def collect_fields(data, prefix=""):
            for field, value in data.items():
                field_name = f"{prefix}{field}"

                if isinstance(value, dict):
                    collect_fields(value, f"{field_name}.")
                else:
                    changed_fields.append(field_name)

        collect_fields(serializer.validated_data)

        serializer.save()

        role = request.user.user_profile.role.name

        log_platform_activity(
            actor=request.user,
            action=f"{role}_profile_updated",
            description=(
                f"{role.capitalize()} {request.user.username} "
                "updated their profile."
            ),
            target_user=request.user,
            metadata={
                "changed_fields": changed_fields,
            },
        )

        return Response({
            "message": "Profile updated successfully.",
            "profile": serializer.data
        })


# =====================================================
# PATIENT HEALTH CONDITION API
# =====================================================

class HealthConditionViewSet(viewsets.ModelViewSet):

    serializer_class = HealthConditionSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):

        if self.request.user.user_profile.role.name != "patient":
            return HealthCondition.objects.none()

        return HealthCondition.objects.filter(
            patient__user=self.request.user
        ).order_by("-created_at")

    def perform_create(self, serializer):

        if self.request.user.user_profile.role.name != "patient":
            raise PermissionDenied(
                "Only patients can manage their health conditions."
            )

        condition = serializer.save(
            patient=self.request.user.patient_profile
        )

        log_platform_activity(
            actor=self.request.user,
            action="health_condition_created",
            description=(
                f"Patient {self.request.user.username} "
                "added a health condition."
            ),
            target_user=self.request.user,
            metadata={
                "condition_id": condition.id,
            },
        )

    def perform_update(self, serializer):

        condition = self.get_object()

        old_values = {
            "condition_name": condition.condition_name,
            "description": condition.description,
            "diagnosed_date": (
                str(condition.diagnosed_date)
                if condition.diagnosed_date else None
            ),
        }

        condition = serializer.save()

        new_values = {
            "condition_name": condition.condition_name,
            "description": condition.description,
            "diagnosed_date": (
                str(condition.diagnosed_date)
                if condition.diagnosed_date else None
            ),
        }

        changed_fields = [
            field
            for field in old_values
            if old_values[field] != new_values[field]
        ]

        if changed_fields:
            log_platform_activity(
                actor=self.request.user,
                action="health_condition_updated",
                description=(
                    f"Patient {self.request.user.username} "
                    "updated a health condition."
                ),
                target_user=self.request.user,
                metadata={
                    "condition_id": condition.id,
                    "changed_fields": changed_fields,
                },
            )

    def perform_destroy(self, instance):

        condition_id = instance.id

        log_platform_activity(
            actor=self.request.user,
            action="health_condition_deleted",
            description=(
                f"Patient {self.request.user.username} "
                "deleted a health condition."
            ),
            target_user=self.request.user,
            metadata={
                "condition_id": condition_id,
            },
        )

        instance.delete()

# =====================================================
# CAREGIVER REQUEST API
# =====================================================

class CaregiverRequestCreateView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can request patient access."
            )

        serializer = CaregiverRequestSerializer(
            data=request.data,
            context={"request": request}
        )

        serializer.is_valid(raise_exception=True)
        assignment = serializer.save()

        log_platform_activity(
            actor=request.user,
            action="caregiver_access_requested",
            description=(
                f"Caregiver {request.user.username} "
                f"requested access to patient "
                f"{assignment.patient.user.username}."
            ),
            target_user=assignment.patient.user,
            metadata={
                "assignment_id": assignment.id,
                "patient_id": assignment.patient.user_id,
                "caregiver_id": request.user.id,
                "status": assignment.status,
            },
        )


        return Response(
            {
                "message": "Patient access request submitted.",
                "assignment": CaregiverAssignmentSerializer(
                    assignment
                ).data
            },
            status=status.HTTP_201_CREATED
        )

class PatientSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        # Only caregivers can search for patients.
        try:
            role = request.user.user_profile.role.name
        except Exception:
            raise PermissionDenied("User role could not be identified.")

        if role != "caregiver":
            raise PermissionDenied("Only caregivers can search for patients.")

        query = request.query_params.get("q", "").strip()

        # Require at least two characters.
        if len(query) < 2:
            return Response([])

        # Exclude patients who already have a pending or active
        # relationship with this caregiver.
        existing_patient_ids = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            status__in=["pending", "active"]
        ).values_list("patient_id", flat=True)

        patients = (
            PatientProfile.objects
            .select_related("user")
            .filter(user__user_profile__role__name="patient")
            .exclude(id__in=existing_patient_ids)
            .filter(
                Q(user__first_name__icontains=query)
                | Q(user__last_name__icontains=query)
                | Q(user__email__icontains=query)
                | Q(user__username__icontains=query)
            )
            .order_by("user__first_name", "user__last_name")[:20]
        )

        results = []

        for patient in patients:
            full_name = patient.user.get_full_name().strip()

            results.append({
                "patient_id": patient.id,
                "name": full_name or patient.user.username,
                "email": patient.user.email,
            })

        return Response(results)
# =====================================================
# PATIENT INCOMING REQUESTS API
# =====================================================

class PatientAssignmentListView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        if request.user.user_profile.role.name != "patient":
            raise PermissionDenied(
                "Only patients can view incoming requests."
            )

        assignments = CaregiverAssignment.objects.filter(
            patient__user=request.user
        ).select_related(
            "patient__user",
            "caregiver__user"
        ).order_by("-created_at")

        serializer = CaregiverAssignmentSerializer(
            assignments,
            many=True
        )

        return Response(serializer.data)


# =====================================================
# PATIENT APPROVAL / REJECTION / REVOCATION API
# =====================================================

class PatientAssignmentActionView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):

        if request.user.user_profile.role.name != "patient":
            raise PermissionDenied(
                "Only patients can manage caregiver access."
            )

        assignment = get_object_or_404(
            CaregiverAssignment,
            pk=pk,
            patient__user=request.user
        )

        new_status = request.data.get("status")

        allowed_transitions = {
            "pending": ["active", "rejected"],
            "active": ["revoked"],
        }

        if new_status not in allowed_transitions.get(
            assignment.status, []
        ):
            return Response(
                {
                    "detail": (
                        f"Cannot change assignment from "
                        f"{assignment.status} to {new_status}."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        old_status = assignment.status

        assignment.status = new_status
        assignment.save(
            update_fields=["status", "updated_at"]
        )

        log_platform_activity(
            actor=request.user,
            action=f"caregiver_access_{new_status}",
            description=(
                f"Patient {request.user.username} "
                f"{new_status} caregiver "
                f"{assignment.caregiver.user.username}'s access."
            ),
            target_user=assignment.caregiver.user,
            metadata={
                "assignment_id": assignment.id,
                "patient_id": request.user.id,
                "caregiver_id": assignment.caregiver.user_id,
                "previous_status": old_status,
                "new_status": new_status,
            },
        )


        return Response({
            "message": f"Caregiver access status updated to {new_status}.",
            "assignment": CaregiverAssignmentSerializer(
                assignment
            ).data
        })


# =====================================================
# CAREGIVER CONNECTED PATIENTS API
# =====================================================


class CaregiverPatientListView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can view their patient connections."
            )

        assignments = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            status="active"
        ).select_related(
            "patient__user",
            "caregiver__user"
        ).order_by("-created_at")

        serializer = CaregiverAssignmentSerializer(
            assignments,
            many=True
        )

        return Response(serializer.data)


# =====================================================
# CAREGIVER: AUTHORIZED PATIENT MEDICINES
# =====================================================

class CaregiverPatientMedicinesView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, patient_id):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can access this endpoint."
            )

        assignment = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            patient_id=patient_id,
            status="active"
        ).first()

        if not assignment:
            raise PermissionDenied(
                "You do not have active access to this patient."
            )

        medicines = Medicine.objects.filter(
            owner=assignment.patient.user,
            is_active=True
        ).order_by("-created_at")

        return Response(
            MedicineSerializer(medicines, many=True).data
        )


# =====================================================
# CAREGIVER: AUTHORIZED PATIENT TODAY'S DOSES
# =====================================================

class CaregiverPatientTodayDosesView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, patient_id):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can access this endpoint."
            )

        assignment = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            patient_id=patient_id,
            status="active"
        ).first()

        if not assignment:
            raise PermissionDenied(
                "You do not have active access to this patient."
            )

        today = timezone.localdate()

        generate_doses_for_date(today)

        doses = ScheduledDose.objects.filter(
            schedule__medicine__owner=assignment.patient.user,
            due_at__date=today
        ).select_related(
            "schedule__medicine"
        ).order_by("due_at")

        return Response(
            ScheduledDoseSerializer(doses, many=True).data
        )


# =====================================================
# CAREGIVER: AUTHORIZED PATIENT ADHERENCE
# =====================================================

class CaregiverPatientAdherenceView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, patient_id):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can access this endpoint."
            )

        assignment = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            patient_id=patient_id,
            status="active"
        ).first()

        if not assignment:
            raise PermissionDenied(
                "You do not have active access to this patient."
            )

        doses = ScheduledDose.objects.filter(
            schedule__medicine__owner=assignment.patient.user,
            due_at__lte=timezone.now()
        )

        total = doses.count()
        taken = doses.filter(status="taken").count()
        skipped = doses.filter(status="skipped").count()
        pending = doses.filter(status="pending").count()

        return Response({
            "patient": assignment.patient.user.get_full_name(),
            "eligible_doses": total,
            "taken": taken,
            "skipped": skipped,
            "pending": pending,
            "adherence_percent": (
                round(taken / total * 100, 1)
                if total else 0
            )
        })

# =====================================================
# FCM DEVICE REGISTRATION API
# =====================================================

class DeviceTokenRegisterView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        serializer = DeviceTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        token = serializer.validated_data["token"]
        platform = serializer.validated_data["platform"]

        # A device token belongs to one account at a time.
        # This also handles a user logging out and another
        # user registering on the same browser.
        device, created = DeviceToken.objects.update_or_create(
            token=token,
            defaults={
                "user": request.user,
                "platform": platform,
                "is_active": True,
            }
        )
        log_platform_activity(
    actor=request.user,
    action=(
        "push_device_registered"
        if created
        else "push_device_reactivated"
    ),
    description=(
        f"User {request.user.username} "
        "registered or updated a push notification device."
    ),
    target_user=request.user,
    metadata={
        "device_id": device.id,
        "platform": platform,
    },
)
        return Response(
            {
                "message": "Device registered successfully.",
                "device": DeviceTokenSerializer(device).data,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )


# =====================================================
# FCM DEVICE UNREGISTER API
# =====================================================


class DeviceTokenUnregisterView(APIView):

    permission_classes = [IsAuthenticated]

    def delete(self, request):

        token = request.data.get("token")

        if not token:
            return Response(
                {"detail": "Device token is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        device = DeviceToken.objects.filter(
            user=request.user,
            token=token,
        ).first()

        # Make unregister idempotent.
        # An already absent token is not an error.
        if not device:
            return Response(
                {
                    "message": "Device was already unregistered.",
                    "registered": False,
                },
                status=status.HTTP_200_OK
            )

        device_id = device.id
        platform = device.platform

        device.delete()

        log_platform_activity(
            actor=request.user,
            action="push_device_unregistered",
            description=(
                f"User {request.user.username} "
                "unregistered a push notification device."
            ),
            target_user=request.user,
            metadata={
                "device_id": device_id,
                "platform": platform,
            },
        )

        return Response(
            {
                "message": "Device unregistered successfully.",
                "registered": False,
            },
            status=status.HTTP_200_OK
        )



class DeviceTokenStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        token = request.query_params.get("token", "").strip()

        if not token:
            return Response({
                "enabled": False,
                "registered": False,
            })

        device = DeviceToken.objects.filter(
            user=request.user,
            token=token,
            platform="web",
            is_active=True,
        ).first()

        return Response({
            "enabled": device is not None,
            "registered": device is not None,
            "device_id": device.id if device else None,
        })


# =====================================================
# NOTIFICATION HISTORY API
# =====================================================

class NotificationHistoryView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        notifications = NotificationEvent.objects.filter(
            user=request.user
        ).order_by("-created_at")[:100]

        serializer = NotificationEventSerializer(
            notifications,
            many=True
        )

        unread_count = NotificationEvent.objects.filter(
            user=request.user,
            is_read=False
        ).count()

        return Response({
            "notifications": serializer.data,
            "unread_count": unread_count,
        })


# =====================================================
# MARK INDIVIDUAL NOTIFICATION AS READ
# =====================================================

class NotificationMarkReadView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):

        notification = get_object_or_404(
            NotificationEvent,
            pk=pk,
            user=request.user
        )

        notification.is_read = True
        notification.save(update_fields=["is_read"])

        return Response({
            "message": "Notification marked as read.",
            "notification": NotificationEventSerializer(
                notification
            ).data,
        })


# =====================================================
# MARK ALL NOTIFICATIONS AS READ
# =====================================================

class NotificationMarkAllReadView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        updated = NotificationEvent.objects.filter(
            user=request.user,
            is_read=False
        ).update(is_read=True)

        return Response({
            "message": "All notifications marked as read.",
            "updated_count": updated,
        })

class DoseSnoozeView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request, pk):

        dose = (
            ScheduledDose.objects
            .filter(
                pk=pk,
                schedule__medicine__owner=request.user,
            )
            .select_related("schedule__medicine")
            .first()
        )

        if not dose:
            return Response(
                {"detail": "Dose not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if dose.status != "pending":
            return Response(
                {"detail": "Only pending doses can be snoozed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.now()

        if dose.due_at > now:
            return Response(
                {"detail": "This dose is not due yet."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if dose.snooze_count >= 3:
            return Response(
                {"detail": "Maximum snooze limit reached."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if dose.snoozed_until and dose.snoozed_until > now:
            return Response(
                {
                    "detail": "This reminder is already snoozed.",
                    "snoozed_until": dose.snoozed_until,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        dose.snooze_count += 1
        dose.snoozed_until = now + timedelta(minutes=10)

        dose.save(
            update_fields=[
                "snooze_count",
                "snoozed_until",
            ]
        )
        medicine = dose.schedule.medicine

        log_platform_activity(
            actor=request.user,
            action="medicine_reminder_snoozed",
            description=(
                f"Patient {request.user.username} "
                f"snoozed the reminder for {medicine.name}."
            ),
            target_user=request.user,
            metadata={
                "dose_id": dose.id,
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                "snooze_count": dose.snooze_count,
                "snoozed_until": dose.snoozed_until.isoformat(),
            },
        )

        return Response({
            "message": "Medication reminder snoozed for 10 minutes.",
            "snoozed_until": dose.snoozed_until,
            "snooze_count": dose.snooze_count,
        })

# =====================================================
# GOOGLE CALENDAR INTEGRATION APIs
# =====================================================

GOOGLE_CALENDAR_STATE_SALT = "pillsync.google-calendar.oauth"


def is_patient_user(user):
    try:
        return user.user_profile.role.name == "patient"
    except Exception:
        return False


# =====================================================
# 1. CONNECT GOOGLE CALENDAR
# =====================================================

class GoogleCalendarConnectView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        if not is_patient_user(request.user):
            raise PermissionDenied(
                "Only patients can connect Google Calendar."
            )

        # Sign the authenticated user's ID.
        # The signature expires after 10 minutes.
        code_verifier = secrets.token_urlsafe(64)

        signed_state = signing.dumps(
            {
                "user_id": request.user.id,
                "code_verifier": code_verifier,
            },
            salt=GOOGLE_CALENDAR_STATE_SALT,
        )

        try:
            authorization_url, returned_state = get_google_authorization_url(
                signed_state,
                code_verifier,
            )
            log_platform_activity(
    actor=request.user,
    action="google_calendar_connection_started",
    description=(
        f"Patient {request.user.username} "
        "started Google Calendar authorization."
    ),
    target_user=request.user,
    metadata={
        "provider": "google_calendar",
    },
)
            return Response({
                "authorization_url": authorization_url,
                "state": returned_state,
            })

        except Exception:
            logger.exception(
                "Google Calendar authorization URL generation failed for user %s.",
                request.user.id,
            )
            return Response(
                {"detail": "Unable to start Google Calendar connection."},
                status=503,
            )


# =====================================================
# 2. GOOGLE OAUTH CALLBACK
# =====================================================


class GoogleCalendarCallbackView(APIView):

    permission_classes = [AllowAny]
    authentication_classes = []

    def redirect_to_frontend(self, result, message):

        frontend_url = (
            f"{settings.FRONTEND_URL.rstrip('/')}/app/reminders"
        )

        query_params = urlencode({
            "google_calendar": result,
            "message": message
        })

        return HttpResponseRedirect(
            f"{frontend_url}?{query_params}"
        )

    def get(self, request):

        google_error = request.query_params.get("error")

        if google_error:
            return self.redirect_to_frontend(
                "error",
                "Google Calendar authorization was cancelled or denied."
            )

        code = request.query_params.get("code")
        state = request.query_params.get("state")

        if not code or not state:
            return self.redirect_to_frontend(
                "error",
                "Authorization code or state is missing."
            )

        # Validate the signed state and its expiry.
        try:
            state_data = signing.loads(
                state,
                salt=GOOGLE_CALENDAR_STATE_SALT,
                max_age=600,
            )

            user_id = state_data.get("user_id")
            code_verifier = state_data.get("code_verifier")

            if not user_id or not code_verifier:
                raise signing.BadSignature("Invalid OAuth state.")

        except signing.SignatureExpired:
            return self.redirect_to_frontend(
                "error",
                "Google authorization session expired. Please reconnect."
            )

        except signing.BadSignature:
            return self.redirect_to_frontend(
                "error",
                "Invalid Google authorization state."
            )

        user = User.objects.filter(pk=user_id).first()

        if not user or not is_patient_user(user):
            return self.redirect_to_frontend(
                "error",
                "Invalid or unauthorized PillSync user."
            )

        try:

            credentials = exchange_google_authorization_code(
                code=code,
                state=state,
                code_verifier=code_verifier,
            )

            if not credentials.refresh_token:
                raise ValueError(
                    "Google did not return a refresh token."
                )

            encrypted_refresh_token = encrypt_refresh_token(
                credentials.refresh_token
            )

            connection, created = (
                GoogleCalendarConnection.objects.update_or_create(
                    user=user,
                    defaults={
                        "refresh_token_encrypted": encrypted_refresh_token,
                        "calendar_id": "primary",
                        "scopes": list(
                            credentials.scopes
                            or settings.GOOGLE_CALENDAR_SCOPES
                        ),
                    }
                )
            )

            logger.info(
                "Google Calendar connected successfully for user %s.",
                user.id
            )
            log_platform_activity(
    actor=user,
    action="google_calendar_connected",
    description=(
        f"Patient {user.username} "
        "connected Google Calendar successfully."
    ),
    target_user=user,
    metadata={
        "provider": "google_calendar",
        "connection_created": created,
    },
)
            return self.redirect_to_frontend(
                "connected",
                "Google Calendar connected successfully."
            )

        except Exception:

            logger.exception(
                "Google Calendar OAuth callback failed for user %s.",
                user.id
            )

            return self.redirect_to_frontend(
                "error",
                "Google Calendar connection failed. Please try again."
            )



# =====================================================
# 3. GOOGLE CALENDAR CONNECTION STATUS
# =====================================================

class GoogleCalendarStatusView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        if not is_patient_user(request.user):
            raise PermissionDenied(
                "Only patients can access Google Calendar."
            )

        connection = GoogleCalendarConnection.objects.filter(
            user=request.user
        ).first()

        if not connection:
            return Response({
                "connected": False,
                "calendar_id": None,
                "connected_at": None,
                "synced_events": 0
            })

        return Response({
            "connected": True,
            "calendar_id": connection.calendar_id,
            "connected_at": connection.connected_at,
            "synced_events": connection.calendar_events.count()
        })


# =====================================================
# 4. SYNC PILL SYNC DOSAGE SCHEDULES TO GOOGLE CALENDAR
# =====================================================

class GoogleCalendarSyncView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        if not is_patient_user(request.user):
            raise PermissionDenied(
                "Only patients can synchronize Google Calendar."
            )

        connection = GoogleCalendarConnection.objects.filter(
            user=request.user
        ).first()

        if not connection:
            return Response(
                {
                    "detail": "Connect your Google Calendar before syncing."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        schedules = DosageSchedule.objects.filter(
            medicine__owner=request.user
        ).select_related("medicine")

        total_created = 0
        total_updated = 0
        total_deleted = 0

        try:
            for schedule in schedules:

                result = sync_schedule_to_google_calendar(
                    schedule,
                    connection
                )

                total_created += result["created"]
                total_updated += result["updated"]
                total_deleted += result["deleted"]
            log_platform_activity(
    actor=request.user,
    action="google_calendar_synced",
    description=(
        f"Patient {request.user.username} "
        "synchronized PillSync schedules with Google Calendar."
    ),
    target_user=request.user,
    metadata={
        "created": total_created,
        "updated": total_updated,
        "deleted": total_deleted,
        "total_synced_events": connection.calendar_events.count(),
    },
)
            return Response({
                "message": "Google Calendar synchronization completed.",
                "created": total_created,
                "updated": total_updated,
                "deleted": total_deleted,
                "synced_events": connection.calendar_events.count()
            })

        
        except RefreshError:
            logger.exception(
                "Google Calendar credentials expired or revoked for user %s.",
                request.user.id,
            )

            log_platform_activity(
                actor=request.user,
                action="google_calendar_sync_failed",
                description=(
                    "Google Calendar synchronization requires "
                    "reauthorization because Google credentials "
                    "are expired or revoked."
                ),
                target_user=request.user,
                metadata={
                    "provider": "google_calendar",
                    "reason": "reauthorization_required",
                    "created_before_failure": total_created,
                    "updated_before_failure": total_updated,
                    "deleted_before_failure": total_deleted,
                },
            )

            return Response(
                {
                    "detail": (
                        "Your Google Calendar authorization has expired "
                        "or been revoked. Please disconnect and reconnect "
                        "your Google account."
                    ),
                    "reconnect_required": True,
                    "created": total_created,
                    "updated": total_updated,
                    "deleted": total_deleted,
                },
                status=status.HTTP_409_CONFLICT,
            )

        except Exception:
            logger.exception(
                "Google Calendar sync failed for user %s.",
                request.user.id
            )

            log_platform_activity(
                actor=request.user,
                action="google_calendar_sync_failed",
                description=(
                    f"Google Calendar synchronization failed "
                    f"for patient {request.user.username}."
                ),
                target_user=request.user,
                metadata={
                    "created_before_failure": total_created,
                    "updated_before_failure": total_updated,
                    "deleted_before_failure": total_deleted,
                },
            )

            return Response(
                {
                    "detail": (
                        "Google Calendar synchronization failed. "
                        "Some events may already have been synchronized. "
                        "You can safely retry."
                    ),
                    "created": total_created,
                    "updated": total_updated,
                    "deleted": total_deleted
                },
                status=status.HTTP_502_BAD_GATEWAY
            )



# =====================================================
# 5. DISCONNECT GOOGLE CALENDAR
# =====================================================


class GoogleCalendarDisconnectView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        if not is_patient_user(request.user):
            raise PermissionDenied(
                "Only patients can disconnect Google Calendar."
            )

        connection = GoogleCalendarConnection.objects.filter(
            user=request.user
        ).first()

        if not connection:
            return Response({
                "message": "Google Calendar is already disconnected.",
                "connected": False,
                "google_events_deleted": True,
            })

        google_events_deleted = True

        # Attempt to remove the events from Google's Calendar.
        # An expired/revoked token must not prevent local disconnection.
        mappings = list(
            connection.calendar_events.select_related("schedule")
        )

        for mapping in mappings:
            try:
                delete_google_calendar_event(
                    connection,
                    mapping
                )

            except RefreshError:
                google_events_deleted = False

                logger.warning(
                    "Google token invalid during disconnect for user %s. "
                    "Continuing with local disconnection.",
                    request.user.id,
                )
                break

            except Exception:
                google_events_deleted = False

                logger.exception(
                    "Unable to delete a Google Calendar event for user %s. "
                    "Continuing with local disconnection.",
                    request.user.id,
                )
                break

        try:
            # This deletes the local connection and its event mappings.
            # It does not delete any remaining events from Google's account.
            connection.delete()

            log_platform_activity(
                actor=request.user,
                action="google_calendar_disconnected",
                description=(
                    f"Patient {request.user.username} "
                    "disconnected Google Calendar."
                ),
                target_user=request.user,
                metadata={
                    "provider": "google_calendar",
                    "google_events_deleted": google_events_deleted,
                },
            )

            if google_events_deleted:
                message = (
                    "Google Calendar disconnected successfully. "
                    "Synced events were also removed."
                )
            else:
                message = (
                    "PillSync disconnected Google Calendar locally. "
                    "Some previously synchronized events may remain "
                    "in your Google Calendar and may need manual removal."
                )

            return Response({
                "message": message,
                "connected": False,
                "google_events_deleted": google_events_deleted,
            })

        except Exception:
            logger.exception(
                "Local Google Calendar disconnection failed for user %s.",
                request.user.id,
            )

            return Response(
                {
                    "detail": (
                        "Unable to remove the local Google Calendar "
                        "connection. Please try again."
                    )
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class RefillPredictionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        predictions = get_user_refill_predictions(request.user)

        return Response(
            {
                "count": len(predictions),
                "results": predictions
            },
            status=status.HTTP_200_OK
        )

class RecordMedicineRefillView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        medicine_id = request.data.get("medicine_id")
        quantity = request.data.get("quantity")
        notes = request.data.get("notes", "")

        if medicine_id is None or quantity is None:
            return Response(
                {"detail": "medicine_id and quantity are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            medicine_id = int(medicine_id)
            quantity = int(quantity)

            if isinstance(request.data.get("quantity"), bool):
                raise ValueError
        except (TypeError, ValueError):
            return Response(
                {"detail": "medicine_id and quantity must be valid integers."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if quantity <= 0:
            return Response(
                {"detail": "Refill quantity must be greater than zero."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not isinstance(notes, str):
            return Response(
                {"detail": "Notes must be text."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            medicine = Medicine.objects.select_for_update().filter(
                id=medicine_id,
                owner=request.user
            ).first()

            if not medicine:
                return Response(
                    {"detail": "Medicine not found."},
                    status=status.HTTP_404_NOT_FOUND
                )

            stock_before = medicine.stock_quantity
            stock_after = stock_before + quantity

            medicine.stock_quantity = stock_after
            medicine.save(update_fields=["stock_quantity"])

            stock_transaction = StockTransaction.objects.create(
                medicine=medicine,
                transaction_type="refill",
                quantity=quantity,
                stock_before=stock_before,
                stock_after=stock_after,
                notes=notes,
                created_by=request.user
            )
            
            log_platform_activity(
                actor=request.user,
                action="medicine_stock_refilled",
                description=(
                    f"Patient {request.user.username} "
                    f"refilled {medicine.name} with {quantity} units."
                ),
                target_user=request.user,
                metadata={
                    "medicine_id": medicine.id,
                    "medicine_name": medicine.name,
                    "transaction_id": stock_transaction.id,
                    "quantity_added": quantity,
                    "stock_before": stock_before,
                    "stock_after": stock_after,
                    "notes": notes,
                },
            )

        return Response(
            {
                "message": "Medicine refill recorded successfully.",
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                "quantity_added": quantity,
                "stock_before": stock_before,
                "stock_after": stock_after,
                "transaction_id": stock_transaction.id,
                "transaction_type": stock_transaction.transaction_type,
                "created_at": stock_transaction.created_at
            },
            status=status.HTTP_201_CREATED
        )


class ManualStockAdjustmentView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        medicine_id = request.data.get("medicine_id")
        new_stock = request.data.get("new_stock")
        notes = request.data.get("notes", "")

        if medicine_id is None or new_stock is None:
            return Response(
                {"detail": "medicine_id and new_stock are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            medicine_id = int(medicine_id)
            new_stock = int(new_stock)

            if isinstance(request.data.get("new_stock"), bool):
                raise ValueError
        except (TypeError, ValueError):
            return Response(
                {"detail": "medicine_id and new_stock must be valid integers."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if new_stock < 0:
            return Response(
                {"detail": "Stock cannot be negative."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not isinstance(notes, str):
            return Response(
                {"detail": "Notes must be text."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if not notes.strip():
            return Response(
                {"detail": "Please provide a reason for the stock adjustment."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            medicine = Medicine.objects.select_for_update().filter(
                id=medicine_id,
                owner=request.user
            ).first()

            if not medicine:
                return Response(
                    {"detail": "Medicine not found."},
                    status=status.HTTP_404_NOT_FOUND
                )

            stock_before = medicine.stock_quantity
            difference = abs(new_stock - stock_before)

            if difference == 0:
                return Response(
                    {"detail": "New stock is the same as the current stock."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            medicine.stock_quantity = new_stock
            medicine.save(update_fields=["stock_quantity"])

            stock_transaction = StockTransaction.objects.create(
                medicine=medicine,
                transaction_type="adjustment",
                quantity=difference,
                stock_before=stock_before,
                stock_after=new_stock,
                notes=notes.strip(),
                created_by=request.user
            )

            log_platform_activity(
                actor=request.user,
                action="medicine_stock_adjusted",
                description=(
                    f"Patient {request.user.username} "
                    f"adjusted stock for {medicine.name} "
                    f"from {stock_before} to {new_stock}."
                ),
                target_user=request.user,
                metadata={
                    "medicine_id": medicine.id,
                    "medicine_name": medicine.name,
                    "transaction_id": stock_transaction.id,
                    "adjustment": (
                        "increase" if new_stock > stock_before else "decrease"
                    ),
                    "quantity_changed": difference,
                    "stock_before": stock_before,
                    "stock_after": new_stock,
                    "notes": notes.strip(),
                },
            )


        return Response(
            {
                "message": "Stock adjusted successfully.",
                "medicine_id": medicine.id,
                "medicine_name": medicine.name,
                "adjustment": "increase" if new_stock > stock_before else "decrease",
                "quantity_changed": difference,
                "stock_before": stock_before,
                "stock_after": new_stock,
                "transaction_id": stock_transaction.id,
                "transaction_type": stock_transaction.transaction_type,
                "created_at": stock_transaction.created_at
            },
            status=status.HTTP_200_OK
        )


class StockTransactionHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        transactions = StockTransaction.objects.filter(
            medicine__owner=request.user
        ).select_related(
            "medicine", "created_by", "related_dose"
        )

        medicine_id = request.query_params.get("medicine_id")

        if medicine_id:
            try:
                medicine_id = int(medicine_id)
            except (TypeError, ValueError):
                return Response(
                    {"detail": "Invalid medicine_id."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            transactions = transactions.filter(medicine_id=medicine_id)

        transactions = transactions.order_by("-created_at")

        results = []

        for item in transactions:
            results.append({
                "id": item.id,
                "medicine_id": item.medicine_id,
                "medicine_name": item.medicine.name,
                "transaction_type": item.transaction_type,
                "quantity": item.quantity,
                "stock_before": item.stock_before,
                "stock_after": item.stock_after,
                "related_dose_id": item.related_dose_id,
                "notes": item.notes,
                "created_by": (
                    item.created_by.username if item.created_by else None
                ),
                "created_at": item.created_at
            })

        return Response(
            {
                "count": len(results),
                "results": results
            },
            status=status.HTTP_200_OK
        )
# =====================================================
# CAREGIVER: AUTHORIZED PATIENT REFILL PREDICTIONS
# =====================================================

class CaregiverPatientRefillPredictionsView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, patient_id):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can access this endpoint."
            )

        assignment = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            patient_id=patient_id,
            status="active"
        ).select_related(
            "patient__user"
        ).first()

        if not assignment:
            raise PermissionDenied(
                "You do not have active access to this patient."
            )

        predictions = get_user_refill_predictions(
            assignment.patient.user
        )

        return Response(
            {
                "count": len(predictions),
                "results": predictions
            },
            status=status.HTTP_200_OK
        )


# =====================================================
# CAREGIVER: AUTHORIZED PATIENT STOCK TRANSACTIONS
# =====================================================

class CaregiverPatientStockTransactionsView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, patient_id):

        if request.user.user_profile.role.name != "caregiver":
            raise PermissionDenied(
                "Only caregivers can access this endpoint."
            )

        assignment = CaregiverAssignment.objects.filter(
            caregiver__user=request.user,
            patient_id=patient_id,
            status="active"
        ).select_related(
            "patient__user"
        ).first()

        if not assignment:
            raise PermissionDenied(
                "You do not have active access to this patient."
            )

        transactions = StockTransaction.objects.filter(
            medicine__owner=assignment.patient.user
        ).select_related(
            "medicine",
            "created_by",
            "related_dose"
        ).order_by("-created_at")

        medicine_id = request.query_params.get("medicine_id")

        if medicine_id:
            try:
                medicine_id = int(medicine_id)
            except (TypeError, ValueError):
                return Response(
                    {"detail": "Invalid medicine_id."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            transactions = transactions.filter(
                medicine_id=medicine_id
            )

        results = []

        for item in transactions:

            results.append({
                "id": item.id,
                "medicine_id": item.medicine_id,
                "medicine_name": item.medicine.name,
                "transaction_type": item.transaction_type,
                "quantity": item.quantity,
                "stock_before": item.stock_before,
                "stock_after": item.stock_after,
                "related_dose_id": item.related_dose_id,
                "notes": item.notes,
                "created_by": (
                    item.created_by.username
                    if item.created_by else None
                ),
                "created_at": item.created_at
            })

        return Response(
            {
                "count": len(results),
                "results": results
            },
            status=status.HTTP_200_OK
        )


# =====================================================
# ADMIN API HELPERS
# =====================================================


# =====================================================
# PLATFORM ACTIVITY / AUDIT LOGGING HELPER
# =====================================================

def log_platform_activity(
    actor,
    action,
    description,
    target_user=None,
    metadata=None,
):
    return PlatformActivityLog.objects.create(
        actor=actor,
        action=action,
        description=description,
        target_user=target_user,
        metadata=metadata or {},
    )


# Backward compatibility for existing Admin activity calls.
def log_admin_activity(
    actor,
    action,
    description,
    target_user=None,
    metadata=None,
):
    return log_platform_activity(
        actor=actor,
        action=action,
        description=description,
        target_user=target_user,
        metadata=metadata,
    )



# =====================================================
# ADMIN 1: DASHBOARD OVERVIEW
# =====================================================

class AdminDashboardView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        total_users = AdminUser.objects.count()
        active_users = AdminUser.objects.filter(
            is_active=True
        ).count()

        patient_count = AdminUser.objects.filter(
            user_profile__role__name="patient"
        ).count()

        caregiver_count = AdminUser.objects.filter(
            user_profile__role__name="caregiver"
        ).count()

        admin_count = AdminUser.objects.filter(
            user_profile__role__name="admin"
        ).count()

        assignments = CaregiverAssignment.objects.all()

        assignment_stats = {
            "total": assignments.count(),
            "pending": assignments.filter(status="pending").count(),
            "active": assignments.filter(status="active").count(),
            "rejected": assignments.filter(status="rejected").count(),
            "revoked": assignments.filter(status="revoked").count(),
        }

        dose_stats = {
            "total": ScheduledDose.objects.count(),
            "taken": ScheduledDose.objects.filter(
                status="taken"
            ).count(),
            "skipped": ScheduledDose.objects.filter(
                status="skipped"
            ).count(),
            "pending": ScheduledDose.objects.filter(
                status="pending"
            ).count(),
        }

        recent_activities = PlatformActivityLog.objects.select_related(
            "actor",
            "target_user",
        )[:10]

        return Response({
            "users": {
                "total": total_users,
                "active": active_users,
                "inactive": total_users - active_users,
                "patients": patient_count,
                "caregivers": caregiver_count,
                "admins": admin_count,
            },
            "assignments": assignment_stats,
            "doses": dose_stats,
            "medicines": {
                "total": Medicine.objects.count(),
                "active": Medicine.objects.filter(
                    is_active=True
                ).count(),
            },
            "notifications": {
                "total": NotificationEvent.objects.count(),
                "unread": NotificationEvent.objects.filter(
                    is_read=False
                ).count(),
                "devices": DeviceToken.objects.filter(
                    is_active=True
                ).count(),
            },
            "recent_activities": (
                PlatformActivityLogSerializer(
                    recent_activities,
                    many=True
                ).data
            ),
        })


# =====================================================
# ADMIN 2: USER MANAGEMENT
# =====================================================

class AdminUserListView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        queryset = AdminUser.objects.select_related(
            "user_profile__role"
        ).order_by("-date_joined")

        search = request.query_params.get("search", "").strip()
        role = request.query_params.get("role", "").strip()
        account_status = request.query_params.get(
            "status", ""
        ).strip()

        if search:
            queryset = queryset.filter(
                Q(username__icontains=search)
                | Q(email__icontains=search)
                | Q(first_name__icontains=search)
                | Q(last_name__icontains=search)
            )

        if role in ["patient", "caregiver", "admin"]:
            queryset = queryset.filter(
                user_profile__role__name=role
            )

        if account_status == "active":
            queryset = queryset.filter(is_active=True)

        elif account_status == "inactive":
            queryset = queryset.filter(is_active=False)

        serializer = AdminUserSerializer(
            queryset,
            many=True
        )

        return Response({
            "count": queryset.count(),
            "results": serializer.data,
        })


class AdminUserStatusView(APIView):

    permission_classes = [IsAdminUser]

    def patch(self, request, user_id):

        target_user = get_object_or_404(
            AdminUser,
            pk=user_id
        )

        if target_user.pk == request.user.pk:
            return Response(
                {
                    "detail": (
                        "You cannot change your own account status "
                        "from User Management."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if target_user.is_superuser:
            return Response(
                {
                    "detail": (
                        "Superuser accounts cannot be modified "
                        "through this endpoint."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = AdminUserStatusSerializer(
            target_user,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        old_status = target_user.is_active

        serializer.save()

        if old_status != target_user.is_active:
            action = (
                "user_activated"
                if target_user.is_active
                else "user_deactivated"
            )

            log_admin_activity(
                actor=request.user,
                action=action,
                description=(
                    f"Admin changed account status for "
                    f"{target_user.username} to "
                    f"{'active' if target_user.is_active else 'inactive'}."
                ),
                target_user=target_user,
                metadata={
                    "previous_status": old_status,
                    "new_status": target_user.is_active,
                },
            )

        return Response({
            "message": "User account status updated successfully.",
            "user": AdminUserSerializer(target_user).data,
        })


# =====================================================
# ADMIN 3: CAREGIVER ASSIGNMENT MANAGEMENT
# =====================================================

class AdminAssignmentListView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        queryset = CaregiverAssignment.objects.select_related(
            "patient__user",
            "caregiver__user",
        ).order_by("-created_at")

        assignment_status = request.query_params.get(
            "status", ""
        ).strip()

        search = request.query_params.get(
            "search", ""
        ).strip()

        valid_statuses = [
            choice[0]
            for choice in CaregiverAssignment.STATUS_CHOICES
        ]

        if assignment_status in valid_statuses:
            queryset = queryset.filter(
                status=assignment_status
            )

        if search:
            queryset = queryset.filter(
                Q(patient__user__username__icontains=search)
                | Q(patient__user__email__icontains=search)
                | Q(patient__user__first_name__icontains=search)
                | Q(patient__user__last_name__icontains=search)
                | Q(caregiver__user__username__icontains=search)
                | Q(caregiver__user__email__icontains=search)
                | Q(caregiver__user__first_name__icontains=search)
                | Q(caregiver__user__last_name__icontains=search)
            )

        serializer = AdminCaregiverAssignmentSerializer(
            queryset,
            many=True
        )

        return Response({
            "count": queryset.count(),
            "results": serializer.data,
        })


class AdminAssignmentStatusView(APIView):

    permission_classes = [IsAdminUser]

    def patch(self, request, assignment_id):

        assignment = get_object_or_404(
            CaregiverAssignment.objects.select_related(
                "patient__user",
                "caregiver__user",
            ),
            pk=assignment_id,
        )

        new_status = request.data.get("status")

        valid_statuses = [
            choice[0]
            for choice in CaregiverAssignment.STATUS_CHOICES
        ]

        if new_status not in valid_statuses:
            return Response(
                {
                    "detail": "Invalid assignment status.",
                    "allowed_statuses": valid_statuses,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        old_status = assignment.status

        if old_status == new_status:
            return Response({
                "message": "Assignment already has this status.",
                "assignment": AdminCaregiverAssignmentSerializer(
                    assignment
                ).data,
            })

        assignment.status = new_status
        assignment.save(update_fields=["status", "updated_at"])

        log_admin_activity(
            actor=request.user,
            action="caregiver_assignment_updated",
            description=(
                f"Admin changed caregiver assignment "
                f"{assignment.id} from {old_status} to {new_status}."
            ),
            target_user=assignment.patient.user,
            metadata={
                "assignment_id": assignment.id,
                "patient_id": assignment.patient.user_id,
                "caregiver_id": assignment.caregiver.user_id,
                "previous_status": old_status,
                "new_status": new_status,
            },
        )

        return Response({
            "message": "Caregiver assignment updated successfully.",
            "assignment": AdminCaregiverAssignmentSerializer(
                assignment
            ).data,
        })


# =====================================================
# ADMIN 4: PLATFORM ACTIVITY LOGS
# =====================================================

class AdminActivityListView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        queryset = PlatformActivityLog.objects.select_related(
            "actor",
            "target_user",
        ).all()

        action = request.query_params.get("action", "").strip()

        search = request.query_params.get("search", "").strip()

        if action:
            queryset = queryset.filter(action=action)

        if search:
            queryset = queryset.filter(
                Q(description__icontains=search)
                | Q(action__icontains=search)
                | Q(actor__username__icontains=search)
                | Q(target_user__username__icontains=search)
            )

        queryset = queryset.order_by("-created_at")

        serializer = PlatformActivityLogSerializer(
            queryset[:200],
            many=True,
        )

        return Response({
            "count": queryset.count(),
            "results": serializer.data,
        })


# =====================================================
# ADMIN 5: GLOBAL NOTIFICATION SETTINGS
# =====================================================

class AdminNotificationSettingsView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        settings_obj, created = (
            PlatformNotificationSettings.objects.get_or_create(
                pk=1
            )
        )

        return Response(
            PlatformNotificationSettingsSerializer(
                settings_obj
            ).data
        )

    def patch(self, request):

        settings_obj, created = (
            PlatformNotificationSettings.objects.get_or_create(
                pk=1
            )
        )

        serializer = PlatformNotificationSettingsSerializer(
            settings_obj,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        old_values = {
            field: getattr(settings_obj, field)
            for field in serializer.validated_data
        }

        serializer.save(updated_by=request.user)

        changed_values = {
            field: {
                "old": old_values[field],
                "new": getattr(settings_obj, field),
            }
            for field in old_values
            if old_values[field] != getattr(settings_obj, field)
        }

        if changed_values:
            log_admin_activity(
                actor=request.user,
                action="notification_settings_updated",
                description=(
                    "Admin updated global notification settings."
                ),
                metadata=changed_values,
            )

        return Response({
            "message": "Notification settings updated successfully.",
            "settings": PlatformNotificationSettingsSerializer(
                settings_obj
            ).data,
        })


# =====================================================
# ADMIN 6: PLATFORM ANALYTICS
# =====================================================

class AdminAnalyticsView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        now = timezone.now()
        last_30_days = now - timedelta(days=30)

        dose_queryset = ScheduledDose.objects.filter(
            due_at__gte=last_30_days
        )

        total_doses = dose_queryset.count()

        taken_doses = dose_queryset.filter(
            status="taken"
        ).count()

        skipped_doses = dose_queryset.filter(
            status="skipped"
        ).count()

        pending_doses = dose_queryset.filter(
            status="pending"
        ).count()

        completed_doses = taken_doses + skipped_doses

        adherence = (
            round(
                (taken_doses / completed_doses) * 100,
                2
            )
            if completed_doses
            else 0
        )

        notification_queryset = NotificationEvent.objects.filter(
            created_at__gte=last_30_days
        )

        notification_breakdown = list(
            notification_queryset.values(
                "notification_type"
            ).annotate(
                total=Count("id")
            ).order_by("-total")
        )

        daily_doses = list(
            dose_queryset.extra(
                select={"day": "DATE(due_at)"}
            ).values("day").annotate(
                total=Count("id")
            ).order_by("day")
        )

        return Response({
            "period": "last_30_days",
            "users": {
                "total": AdminUser.objects.count(),
                "new": AdminUser.objects.filter(
                    date_joined__gte=last_30_days
                ).count(),
                "active": AdminUser.objects.filter(
                    is_active=True
                ).count(),
            },
            "doses": {
                "total": total_doses,
                "taken": taken_doses,
                "skipped": skipped_doses,
                "pending": pending_doses,
                "adherence_percentage": adherence,
                "daily": daily_doses,
            },
            "medicines": {
                "total": Medicine.objects.count(),
                "active": Medicine.objects.filter(
                    is_active=True
                ).count(),
                "low_stock": Medicine.objects.filter(
                    is_active=True,
                    stock_quantity__lte=models.F(
                        "low_stock_threshold"
                    )
                ).count(),
            },
            "assignments": {
                "total": CaregiverAssignment.objects.count(),
                "active": CaregiverAssignment.objects.filter(
                    status="active"
                ).count(),
            },
            "notifications": {
                "total": notification_queryset.count(),
                "unread": notification_queryset.filter(
                    is_read=False
                ).count(),
                "breakdown": notification_breakdown,
            },
        })


class AdminInvitationCreateView(APIView):
    permission_classes = [IsAdminUser]

    @transaction.atomic
    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()

        if not email:
            return Response(
                {"detail": "Email address is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from django.core.validators import validate_email
        from django.core.exceptions import ValidationError

        try:
            validate_email(email)
        except ValidationError:
            return Response(
                {"detail": "Enter a valid email address."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if User.objects.filter(email__iexact=email).exists():
            return Response(
                {"detail": "An account with this email already exists."},
                status=status.HTTP_400_BAD_REQUEST
            )

        now = timezone.now()

        # Invalidate any older unused invitations for this email.
        AdminInvitation.objects.filter(
            email__iexact=email,
            used_at__isnull=True,
            expires_at__gt=now
        ).update(expires_at=now)

        # Generate a high-entropy, readable activation code.
        code = secrets.token_hex(16).upper()

        invitation = AdminInvitation.objects.create(
            email=email,
            code_hash=AdminInvitation.hash_code(code),
            created_by=request.user,
            expires_at=now + timedelta(hours=48)
        )

        subject = "Your PillSync Admin Activation Code"

        message = f"""
Hello,

An administrator has invited you to create an Admin account
on PillSync.

Your Admin activation code is:

{code}

This code is valid for 48 hours and can only be used once.

It is restricted to this email address: {email}

If you did not expect this invitation, please ignore this email.

Regards,
PillSync Administration Team
"""

        try:
            sent = send_mail(
                subject=subject,
                message=message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[email],
                fail_silently=False,
            )

            if sent != 1:
                raise APIException(
                    "The activation email could not be delivered."
                )

        except Exception as exc:
            # The atomic transaction rolls back the invitation.
            raise APIException(
                "Unable to send the activation email. "
                "Please check the email configuration and try again."
            ) from exc

        log_admin_activity(
            actor=request.user,
            action="admin_invitation_created",
            description="Admin generated an account invitation.",
            metadata={
                "email": email,
                "expires_at": invitation.expires_at.isoformat()
            }
        )

        return Response(
            {
                "message": (
                    f"Admin activation code sent successfully to {email}."
                ),
                "email": email,
                "expires_at": invitation.expires_at
            },
            status=status.HTTP_201_CREATED
        )

# =====================================================
# ADMIN 7: PLATFORM SYSTEM SETTINGS
# =====================================================

class AdminSystemSettingsView(APIView):

    permission_classes = [IsAdminUser]

    def get(self, request):

        settings_obj, created = (
            PlatformSettings.objects.get_or_create(pk=1)
        )

        return Response(
            PlatformSettingsSerializer(settings_obj).data
        )

    def patch(self, request):

        settings_obj, created = (
            PlatformSettings.objects.get_or_create(pk=1)
        )

        serializer = PlatformSettingsSerializer(
            settings_obj,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)

        old_values = {
            field: getattr(settings_obj, field)
            for field in serializer.validated_data
        }

        serializer.save(updated_by=request.user)

        changed_values = {
            field: {
                "old": old_values[field],
                "new": getattr(settings_obj, field),
            }
            for field in old_values
            if old_values[field] != getattr(settings_obj, field)
        }

        if changed_values:
            log_admin_activity(
                actor=request.user,
                action="platform_settings_updated",
                description="Admin updated platform system settings.",
                metadata=changed_values,
            )

        return Response({
            "message": "Platform settings updated successfully.",
            "settings": PlatformSettingsSerializer(
                settings_obj
            ).data,
        })
class ReportDownloadActivityView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        report_type = request.data.get("report_type")
        report_format = request.data.get("format", "csv")

        allowed_report_types = {
            "patient_medication",
            "caregiver_patient",
        }

        if report_type not in allowed_report_types:
            return Response(
                {"detail": "Invalid report type."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if report_format != "csv":
            return Response(
                {"detail": "Unsupported report format."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        role = request.user.user_profile.role.name

        if report_type == "patient_medication" and role != "patient":
            return Response(
                {"detail": "Only patients can download this report type."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if report_type == "caregiver_patient" and role != "caregiver":
            return Response(
                {"detail": "Only caregivers can download this report type."},
                status=status.HTTP_403_FORBIDDEN,
            )

        metadata = {
            "report_type": report_type,
            "format": report_format,
        }

        if report_type == "caregiver_patient":
            patient_id = request.data.get("patient_id")

            if not patient_id:
                return Response(
                    {"detail": "Patient ID is required."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Store the selected profile ID, not patient medical information.
            metadata["patient_profile_id"] = str(patient_id)

        log_platform_activity(
            actor=request.user,
            action="report_downloaded",
            description=(
                f"{role.capitalize()} {request.user.username} "
                f"downloaded a {report_type.replace('_', ' ')} report."
            ),
            target_user=request.user,
            metadata=metadata,
        )

        return Response(
            {"message": "Report download activity recorded."},
            status=status.HTTP_201_CREATED,
        )

class PasswordResetRequestOTPView(APIView):

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):

        email = request.data.get("email", "").strip().lower()

        if not email:
            return Response(
                {"detail": "Please enter your email address."},
                status=status.HTTP_400_BAD_REQUEST
            )

        generic_message = (
            "If an account exists with this email, "
            "a password reset OTP will be sent."
        )

        user = User.objects.filter(
            email__iexact=email,
            is_active=True
        ).first()

        # Return the same response for unknown accounts.
        if not user:
            return Response(
                {"message": generic_message},
                status=status.HTTP_200_OK
            )

        now = timezone.now()

        # Prevent repeated OTP requests within 60 seconds.
        recent_request = PasswordResetOTP.objects.filter(
            user=user,
            created_at__gte=now - timedelta(seconds=60)
        ).exists()

        if recent_request:
            return Response(
                {"message": generic_message},
                status=status.HTTP_200_OK
            )

        otp = str(secrets.randbelow(900000) + 100000)

        reset_record = PasswordResetOTP.objects.create(
            user=user,
            otp_hash=make_password(otp),
            expires_at=now + timedelta(minutes=5)
        )

        subject = "PillSync Password Reset OTP"

        message = f"""
Hello,

We received a request to reset your PillSync password.

Your password reset OTP is: {otp}

This OTP expires in 5 minutes.

If you did not request this password reset, please ignore this email.

Regards,
PillSync Team
"""

        try:
            send_mail(
                subject,
                message,
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
                fail_silently=False
            )

        except Exception:
            reset_record.delete()

            return Response(
                {
                    "detail": (
                        "Unable to send the OTP email. "
                        "Please try again later."
                    )
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        return Response(
            {"message": generic_message},
            status=status.HTTP_200_OK
        )


class PasswordResetConfirmView(APIView):

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        otp = request.data.get("otp", "").strip()
        new_password = request.data.get("new_password", "")

        if not email or not otp or not new_password:
            return Response(
                {"detail": "Email, OTP and new password are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if len(otp) != 6 or not otp.isdigit():
            return Response(
                {"detail": "Invalid or expired OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = User.objects.filter(
            email__iexact=email,
            is_active=True
        ).first()

        if not user:
            return Response(
                {"detail": "Invalid or expired OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            with transaction.atomic():

                reset_record = (
                    PasswordResetOTP.objects
                    .select_for_update()
                    .filter(
                        user=user,
                        is_used=False
                    )
                    .order_by("-created_at")
                    .first()
                )

                if not reset_record:
                    return Response(
                        {"detail": "Invalid or expired OTP."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if reset_record.expires_at <= timezone.now():
                    reset_record.is_used = True
                    reset_record.save(update_fields=["is_used"])

                    return Response(
                        {"detail": "OTP has expired. Request a new OTP."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if reset_record.attempts >= 5:
                    reset_record.is_used = True
                    reset_record.save(update_fields=["is_used"])

                    return Response(
                        {"detail": "Too many attempts. Request a new OTP."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                if not check_password(
                    otp,
                    reset_record.otp_hash
                ):
                    reset_record.attempts += 1

                    if reset_record.attempts >= 5:
                        reset_record.is_used = True

                    reset_record.save(
                        update_fields=["attempts", "is_used"]
                    )

                    return Response(
                        {"detail": "Invalid or expired OTP."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                try:
                    validate_password(new_password, user=user)

                except ValidationError as exc:
                    return Response(
                        {"detail": list(exc.messages)},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                user.set_password(new_password)
                user.save(update_fields=["password"])

                reset_record.is_used = True
                reset_record.save(update_fields=["is_used"])

                # Invalidate other outstanding reset OTPs.
                PasswordResetOTP.objects.filter(
                    user=user,
                    is_used=False
                ).exclude(pk=reset_record.pk).update(
                    is_used=True
                )

        except Exception:
            return Response(
                {"detail": "Unable to reset password. Please try again."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

        return Response(
            {
                "message": "Your PillSync password has been reset successfully."
            },
            status=status.HTTP_200_OK
        )