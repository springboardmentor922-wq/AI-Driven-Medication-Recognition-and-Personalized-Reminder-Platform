from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from rest_framework import serializers

from apps.accounts.models import Role, User
from apps.caregivers.models import CaregiverProfile
from apps.patients.models import PatientProfile


class UserSerializer(serializers.ModelSerializer):
    """Public-safe representation of an authenticated user."""

    class Meta:
        model = User
        fields = ["id", "name", "email", "role", "is_active", "created_at"]
        read_only_fields = ["id", "role", "created_at"]


class RegisterSerializer(serializers.Serializer):
    """Registers a Patient or Caregiver account and initializes their role profile."""

    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=[Role.PATIENT, Role.CAREGIVER])
    contact_number = serializers.CharField(max_length=32)
    date_of_birth = serializers.DateField(required=False, allow_null=True)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email address already exists.")
        return normalized

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_contact_number(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 6:
            raise serializers.ValidationError("Please enter a valid contact number.")
        return cleaned

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data["role"]
        user = User.objects.create_user(
            email=validated_data["email"],
            name=validated_data["name"],
            password=validated_data["password"],
            role=role,
        )
        if role == Role.PATIENT:
            PatientProfile.objects.create(
                user=user,
                contact_number=validated_data["contact_number"],
                date_of_birth=validated_data.get("date_of_birth"),
            )
        elif role == Role.CAREGIVER:
            CaregiverProfile.objects.create(
                user=user,
                contact_number=validated_data["contact_number"],
            )
        return user


class LoginSerializer(serializers.Serializer):
    """Validates email, password, and enforces exact stored role match."""

    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    role = serializers.ChoiceField(choices=[Role.PATIENT, Role.CAREGIVER, Role.ADMIN])

    def validate(self, attrs):
        email = attrs["email"].strip().lower()
        password = attrs["password"]
        requested_role = attrs["role"]

        user = authenticate(email=email, password=password)
        if not user:
            raise serializers.ValidationError({"detail": "Invalid email address or password."})
        if not user.is_active:
            raise serializers.ValidationError({"detail": "This account has been deactivated. Contact an administrator."})
        if user.role != requested_role:
            raise serializers.ValidationError(
                {"detail": f"Role mismatch: this account is registered as {user.role}, not {requested_role}."}
            )
        attrs["user"] = user
        return attrs


class AdminUserCreateSerializer(serializers.Serializer):
    """Admin-only user provisioning (including Admin accounts)."""

    name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=[Role.PATIENT, Role.CAREGIVER, Role.ADMIN])
    contact_number = serializers.CharField(max_length=32, required=False, allow_blank=True, default="")
    date_of_birth = serializers.DateField(required=False, allow_null=True)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return normalized

    @transaction.atomic
    def create(self, validated_data):
        role = validated_data["role"]
        user = User.objects.create_user(
            email=validated_data["email"],
            name=validated_data["name"].strip(),
            password=validated_data["password"],
            role=role,
            is_staff=(role == Role.ADMIN),
        )
        if role == Role.PATIENT:
            PatientProfile.objects.create(
                user=user,
                contact_number=validated_data.get("contact_number", ""),
                date_of_birth=validated_data.get("date_of_birth"),
            )
        elif role == Role.CAREGIVER:
            CaregiverProfile.objects.create(
                user=user,
                contact_number=validated_data.get("contact_number", ""),
            )
        return user
