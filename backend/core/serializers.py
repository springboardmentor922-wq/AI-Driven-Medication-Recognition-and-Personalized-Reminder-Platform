
from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken
from django.utils import timezone
from .models import AdminInvitation
from .models import (
    Role,
    UserProfile,
    PatientProfile,
    CaregiverProfile,
    PlatformActivityLog,
    PlatformNotificationSettings,
    PlatformSettings,
    CaregiverAssignment,
    HealthCondition,
    Medicine,
    DosageSchedule,
    ScheduledDose,
    DeviceToken,
    NotificationEvent,
)

User = get_user_model()


# =====================================================
# REGISTRATION SERIALIZER
# =====================================================

class RegisterSerializer(serializers.Serializer):

    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(
        write_only=True,
        min_length=8,
        trim_whitespace=False
    )
    role = serializers.ChoiceField(
    choices=["patient", "caregiver", "admin"]
)

    admin_invitation_code = serializers.CharField(
    required=False,
    allow_blank=True,
    write_only=True,
    trim_whitespace=True,
    max_length=100
)

    phone_number = serializers.CharField(
        max_length=15,
        required=False,
        allow_blank=True
    )

    date_of_birth = serializers.DateField(
        required=False,
        allow_null=True
    )

    address = serializers.CharField(
        required=False,
        allow_blank=True
    )

    emergency_contact = serializers.CharField(
        max_length=15,
        required=False,
        allow_blank=True
    )

    relationship = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=True
    )

    def validate_email(self, value):
        value = value.strip().lower()

        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return value

    def validate_role(self, value):
        platform_settings = PlatformSettings.objects.filter(pk=1).first()

        if platform_settings:
            if (
                value == "patient"
                and not platform_settings.allow_patient_registration
            ):
                raise serializers.ValidationError(
                    "Patient registration is currently disabled by the administrator."
                )

            if (
                value == "caregiver"
                and not platform_settings.allow_caregiver_registration
            ):
                raise serializers.ValidationError(
                    "Caregiver registration is currently disabled by the administrator."
                )

        return value
    

    def validate(self, attrs):
        role = attrs.get("role")
        code = attrs.get("admin_invitation_code", "").strip()

        if role == "admin" and not code:
            raise serializers.ValidationError({
                "admin_invitation_code": (
                    "An Admin activation code is required."
                )
            })

        if role != "admin" and code:
            raise serializers.ValidationError({
                "admin_invitation_code": (
                    "Activation codes are only accepted for Admin registration."
                )
            })

        return attrs

    @transaction.atomic
    def create(self, validated_data):
        name = validated_data.pop("name").strip()
        email = validated_data.pop("email").lower()
        password = validated_data.pop("password")
        role_name = validated_data.pop("role")

        phone_number = validated_data.pop("phone_number", "")
        invitation_code = validated_data.pop(
            "admin_invitation_code", ""
        ).strip()

        invitation = None

        if role_name == "admin":
            code_hash = AdminInvitation.hash_code(invitation_code)

            invitation = (
                AdminInvitation.objects
                .select_for_update()
                .filter(
                    code_hash=code_hash,
                    email__iexact=email,
                    used_at__isnull=True,
                    expires_at__gt=timezone.now()
                )
                .first()
            )

            if not invitation:
                raise serializers.ValidationError({
                    "admin_invitation_code": (
                        "Invalid, expired, already used, or "
                        "email-mismatched Admin activation code."
                    )
                })

        # Create a unique username from the email.
        base_username = email.split("@")[0]
        username = base_username[:150]
        counter = 1

        while User.objects.filter(username=username).exists():
            suffix = f"_{counter}"
            username = base_username[:150 - len(suffix)] + suffix
            counter += 1

        name_parts = name.split(maxsplit=1)
        first_name = name_parts[0]
        last_name = name_parts[1] if len(name_parts) > 1 else ""

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name
        )

        role = Role.objects.get(name=role_name)

        UserProfile.objects.create(
            user=user,
            role=role,
            phone_number=phone_number
        )

        if role_name == "patient":
            PatientProfile.objects.create(
                user=user,
                date_of_birth=validated_data.get("date_of_birth"),
                address=validated_data.get("address", ""),
                emergency_contact=validated_data.get(
                    "emergency_contact", ""
                )
            )

        elif role_name == "caregiver":
            CaregiverProfile.objects.create(
                user=user,
                relationship=validated_data.get("relationship", ""),
                address=validated_data.get("address", "")
            )

        # Admin accounts do not need a PatientProfile or CaregiverProfile.
        if invitation:
            invitation.used_at = timezone.now()
            invitation.save(update_fields=["used_at"])

        return user

    def to_representation(self, instance):
        profile = instance.user_profile

        return {
            "message": "Registration successful.",
            "user": {
                "id": instance.id,
                "name": instance.get_full_name(),
                "email": instance.email,
                "role": profile.role.name,
            }
        }



# =====================================================
# EMAIL-BASED JWT LOGIN SERIALIZER
# =====================================================

class EmailTokenObtainPairSerializer(serializers.Serializer):

    email = serializers.EmailField()
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False
    )

    def validate(self, attrs):

        email = attrs["email"].strip().lower()
        password = attrs["password"]

        user = User.objects.filter(
            email__iexact=email
        ).first()

        if user is None or not user.check_password(password):
            raise serializers.ValidationError(
                "Invalid email or password."
            )

        if not user.is_active:
            raise serializers.ValidationError(
                "This account is inactive."
            )

        try:
            role = user.user_profile.role.name
        except UserProfile.DoesNotExist:
            raise serializers.ValidationError(
                "User role is not configured. Contact administrator."
            )

        refresh = RefreshToken.for_user(user)

        return {
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": {
                "id": user.id,
                "name": user.get_full_name(),
                "email": user.email,
                "role": role,
            }
        }


# =====================================================
# EXISTING MEDICINE SERIALIZER
# =====================================================

class MedicineSerializer(serializers.ModelSerializer):

    class Meta:
        model = Medicine
        fields = [
            "id", "name", "strength", "form",
            "instructions", "stock_quantity","low_stock_threshold",
            "refill_reminder_days",
            "is_active", "created_at"
        ]
        read_only_fields = ["id", "created_at"]


# =====================================================
# EXISTING DOSAGE SCHEDULE SERIALIZER
# =====================================================

class DosageScheduleSerializer(serializers.ModelSerializer):

    medicine_name = serializers.CharField(
        source="medicine.name",
        read_only=True
    )

    class Meta:
        model = DosageSchedule
        fields = [
            "id", "medicine", "medicine_name", "times","quantity_per_dose",
            "start_date", "end_date", "is_active", "created_at"
        ]
        read_only_fields = [
            "id", "created_at", "medicine_name"
        ]

    def validate_times(self, value):
        import re

        if not isinstance(value, list) or not value:
            raise serializers.ValidationError(
                "Provide at least one HH:MM time."
            )

        if any(
            not isinstance(t, str)
            or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", t)
            for t in value
        ):
            raise serializers.ValidationError(
                "Times must use 24-hour HH:MM format."
            )

        return sorted(set(value))

    def validate_medicine(self, value):
        request = self.context.get("request")

        if request and value.owner_id != request.user.id:
            raise serializers.ValidationError("Not your medicine.")

        return value


# =====================================================
# EXISTING SCHEDULED DOSE SERIALIZER
# =====================================================

class ScheduledDoseSerializer(serializers.ModelSerializer):

    medicine_name = serializers.CharField(
        source="schedule.medicine.name",
        read_only=True
    )

    medicine_strength = serializers.CharField(
        source="schedule.medicine.strength",
        read_only=True
    )

    class Meta:
        model = ScheduledDose
        fields = [
            "id", "due_at", "status",
            "medicine_name", "medicine_strength", "logged_at"
        ]

# =====================================================
# PATIENT PROFILE SERIALIZER
# =====================================================

class PatientProfileSerializer(serializers.ModelSerializer):

    first_name = serializers.CharField(
        source="user.first_name",
        required=False
    )

    last_name = serializers.CharField(
        source="user.last_name",
        required=False
    )

    email = serializers.EmailField(
        source="user.email",
        read_only=True
    )

    phone_number = serializers.CharField(
        source="user.user_profile.phone_number",
        required=False,
        allow_blank=True
    )

    class Meta:
        model = PatientProfile
        fields = [
            "id",
            "first_name",
            "last_name",
            "email",
            "phone_number",
            "date_of_birth",
            "address",
            "emergency_contact",
        ]
        read_only_fields = ["id", "email"]

    def update(self, instance, validated_data):

        user_data = validated_data.pop("user", {})
        user_profile_data = user_data.pop("user_profile", {})

        # Update patient profile fields.
        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()

        # Update Django user information.
        user = instance.user

        for field, value in user_data.items():
            setattr(user, field, value)

        user.save()

        # Update common user profile information.
        if "phone_number" in user_profile_data:
            user_profile = user.user_profile
            user_profile.phone_number = user_profile_data["phone_number"]
            user_profile.save()

        return instance


# =====================================================
# CAREGIVER PROFILE SERIALIZER
# =====================================================

class CaregiverProfileSerializer(serializers.ModelSerializer):

    first_name = serializers.CharField(
        source="user.first_name",
        required=False
    )

    last_name = serializers.CharField(
        source="user.last_name",
        required=False
    )

    email = serializers.EmailField(
        source="user.email",
        read_only=True
    )

    phone_number = serializers.CharField(
        source="user.user_profile.phone_number",
        required=False,
        allow_blank=True
    )

    class Meta:
        model = CaregiverProfile
        fields = [
            "id",
            "first_name",
            "last_name",
            "email",
            "phone_number",
            "relationship",
            "address",
        ]
        read_only_fields = ["id", "email"]

    def update(self, instance, validated_data):

        user_data = validated_data.pop("user", {})
        user_profile_data = user_data.pop("user_profile", {})

        # Update caregiver-specific fields.
        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()

        # Update Django user information.
        user = instance.user

        for field, value in user_data.items():
            setattr(user, field, value)

        user.save()

        # Update common user profile information.
        if "phone_number" in user_profile_data:
            user_profile = user.user_profile
            user_profile.phone_number = user_profile_data["phone_number"]
            user_profile.save()

        return instance


# =====================================================
# HEALTH CONDITION SERIALIZER
# =====================================================

class HealthConditionSerializer(serializers.ModelSerializer):

    class Meta:
        model = HealthCondition
        fields = [
            "id",
            "condition_name",
            "description",
            "diagnosed_date",
            "created_at",
        ]

        read_only_fields = ["id", "created_at"]

# =====================================================
# CAREGIVER ASSIGNMENT SERIALIZERS
# =====================================================

class CaregiverRequestSerializer(serializers.Serializer):

    patient_email = serializers.EmailField()

    def validate_patient_email(self, value):

        value = value.strip().lower()

        patient_user = User.objects.filter(
            email__iexact=value
        ).first()

        if not patient_user:
            raise serializers.ValidationError(
                "No account exists with this email."
            )

        try:
            if patient_user.user_profile.role.name != "patient":
                raise serializers.ValidationError(
                    "The selected account is not a patient."
                )

            patient_profile = patient_user.patient_profile

        except (UserProfile.DoesNotExist, PatientProfile.DoesNotExist):
            raise serializers.ValidationError(
                "Patient profile is not configured."
            )

        request = self.context.get("request")

        if request and patient_user.id == request.user.id:
            raise serializers.ValidationError(
                "You cannot request access to your own account."
            )

        if request:
            existing = CaregiverAssignment.objects.filter(
                patient=patient_profile,
                caregiver=request.user.caregiver_profile
            ).first()

            if existing and existing.status in ("pending", "active"):
                raise serializers.ValidationError(
                    "A pending or active assignment already exists."
                )

        return value

    def create(self, validated_data):

        request = self.context["request"]

        patient_user = User.objects.get(
            email__iexact=validated_data["patient_email"]
        )

        patient_profile = patient_user.patient_profile
        caregiver_profile = request.user.caregiver_profile

        assignment, created = CaregiverAssignment.objects.get_or_create(
            patient=patient_profile,
            caregiver=caregiver_profile,
            defaults={"status": "pending"}
        )

        if not created:
            assignment.status = "pending"
            assignment.save(update_fields=["status", "updated_at"])

        return assignment


class CaregiverAssignmentSerializer(serializers.ModelSerializer):

    patient_name = serializers.CharField(
        source="patient.user.get_full_name",
        read_only=True
    )

    patient_email = serializers.EmailField(
        source="patient.user.email",
        read_only=True
    )
    patient_id = serializers.IntegerField(
        source="patient.id",
        read_only=True
    )
    caregiver_name = serializers.CharField(
        source="caregiver.user.get_full_name",
        read_only=True
    )

    caregiver_email = serializers.EmailField(
        source="caregiver.user.email",
        read_only=True
    )

    relationship = serializers.CharField(
        source="caregiver.relationship",
        read_only=True
    )

    class Meta:
        model = CaregiverAssignment

        fields = [
            "id",
            "patient_name",
            "patient_email",
            "caregiver_name",
            "caregiver_email",
            "relationship",
            "status",
            "created_at",
            "updated_at",
            "patient_id"
        ]

        read_only_fields = fields

# =====================================================
# FCM DEVICE REGISTRATION SERIALIZER
# =====================================================

class DeviceTokenSerializer(serializers.ModelSerializer):

    token = serializers.CharField(
        max_length=512,
        validators=[]
    )

    class Meta:
        model = DeviceToken
        fields = [
            "id",
            "token",
            "platform",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "is_active",
            "created_at",
            "updated_at",
        ]

    def validate_token(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "A valid FCM device token is required."
            )

        return value


# =====================================================
# NOTIFICATION HISTORY SERIALIZER
# =====================================================

class NotificationEventSerializer(serializers.ModelSerializer):

    class Meta:
        model = NotificationEvent
        fields = [
            "id",
            "notification_type",
            "title",
            "message",
            "data",
            "related_dose",
            "is_read",
            "created_at",
        ]

        read_only_fields = fields

# =====================================================
# ADMIN: USER MANAGEMENT SERIALIZERS
# =====================================================

class AdminUserSerializer(serializers.ModelSerializer):

    role = serializers.SerializerMethodField()
    phone_number = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "is_active",
            "date_joined",
            "last_login",
            "role",
            "phone_number",
        ]
        read_only_fields = fields

    def get_role(self, obj):
        try:
            return obj.user_profile.role.name
        except AttributeError:
            return "unassigned"

    def get_phone_number(self, obj):
        try:
            return obj.user_profile.phone_number
        except AttributeError:
            return ""


class AdminUserStatusSerializer(serializers.ModelSerializer):

    class Meta:
        model = User
        fields = ["is_active"]


# =====================================================
# ADMIN: CAREGIVER ASSIGNMENT SERIALIZER
# =====================================================

class AdminCaregiverAssignmentSerializer(serializers.ModelSerializer):

    patient_name = serializers.SerializerMethodField()
    patient_email = serializers.SerializerMethodField()
    caregiver_name = serializers.SerializerMethodField()
    caregiver_email = serializers.SerializerMethodField()
    relationship = serializers.CharField(
        source="caregiver.relationship",
        read_only=True
    )

    class Meta:
        model = CaregiverAssignment
        fields = [
            "id",
            "patient",
            "caregiver",
            "patient_name",
            "patient_email",
            "caregiver_name",
            "caregiver_email",
            "relationship",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "patient",
            "caregiver",
            "patient_name",
            "patient_email",
            "caregiver_name",
            "caregiver_email",
            "relationship",
            "created_at",
            "updated_at",
        ]

    def get_patient_name(self, obj):
        user = obj.patient.user
        return user.get_full_name() or user.username

    def get_patient_email(self, obj):
        return obj.patient.user.email

    def get_caregiver_name(self, obj):
        user = obj.caregiver.user
        return user.get_full_name() or user.username

    def get_caregiver_email(self, obj):
        return obj.caregiver.user.email


# =====================================================
# ADMIN: PLATFORM ACTIVITY SERIALIZER
# =====================================================

class PlatformActivityLogSerializer(serializers.ModelSerializer):

    actor_name = serializers.SerializerMethodField()
    target_user_name = serializers.SerializerMethodField()

    class Meta:
        model = PlatformActivityLog
        fields = [
            "id",
            "actor",
            "actor_name",
            "action",
            "description",
            "target_user",
            "target_user_name",
            "metadata",
            "created_at",
        ]
        read_only_fields = fields

    def get_actor_name(self, obj):
        if not obj.actor:
            return "System"

        return obj.actor.get_full_name() or obj.actor.username

    def get_target_user_name(self, obj):
        if not obj.target_user:
            return None

        return (
            obj.target_user.get_full_name()
            or obj.target_user.username
        )


# =====================================================
# ADMIN: GLOBAL NOTIFICATION SETTINGS SERIALIZER
# =====================================================

class PlatformNotificationSettingsSerializer(serializers.ModelSerializer):

    class Meta:
        model = PlatformNotificationSettings
        fields = "__all__"
        read_only_fields = [
            "id",
            "updated_by",
            "updated_at",
        ]


# =====================================================
# ADMIN: PLATFORM SYSTEM SETTINGS SERIALIZER
# =====================================================

class PlatformSettingsSerializer(serializers.ModelSerializer):

    class Meta:
        model = PlatformSettings
        fields = "__all__"
        read_only_fields = [
            "id",
            "updated_by",
            "updated_at",
        ]
