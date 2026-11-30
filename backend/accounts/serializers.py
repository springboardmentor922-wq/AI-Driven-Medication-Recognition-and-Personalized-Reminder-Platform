from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .models import CaregiverProfile, PatientProfile, Role, User, HealthCondition, CaregiverAssignment


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=["patient", "caregiver"])
    accept_terms = serializers.BooleanField()

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_accept_terms(self, value):
        if not value:
            raise serializers.ValidationError("You must accept the terms.")
        return value

    @transaction.atomic
    def create(self, data):
        role = Role.objects.get(name=data["role"])
        user = User.objects.create_user(
            email=data["email"],
            password=data["password"],
            full_name=data["full_name"],
            role=role,
            terms_accepted_at=timezone.now(),
        )
        if role.name == "patient":
            PatientProfile.objects.create(user=user)
        else:
            CaregiverProfile.objects.create(user=user)
        return user


class PatientProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name")
    email = serializers.EmailField(source="user.email", read_only=True)
    phone_number = serializers.CharField(source="user.phone_number", required=False, allow_null=True)

    class Meta:
        model = PatientProfile
        fields = [
            "full_name", "email", "phone_number", "date_of_birth", "gender",
            "blood_group", "emergency_contact_name", "emergency_contact_phone",
        ]

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        for field, value in user_data.items():
            setattr(instance.user, field, value)
        if user_data:
            instance.user.save()
        return super().update(instance, validated_data)


class CaregiverProfileSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name")
    email = serializers.EmailField(source="user.email", read_only=True)
    phone_number = serializers.CharField(source="user.phone_number", required=False, allow_null=True)

    class Meta:
        model = CaregiverProfile
        fields = ["full_name", "email", "phone_number", "caregiver_type"]

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", {})
        for field, value in user_data.items():
            setattr(instance.user, field, value)
        if user_data:
            instance.user.save()
        return super().update(instance, validated_data)


class AssignmentCreateSerializer(serializers.Serializer):
    caregiver_email = serializers.EmailField()
    patient_email = serializers.EmailField()
    relationship = serializers.CharField(required=False, allow_blank=True)
    receives_alerts = serializers.BooleanField(default=True)

    def validate(self, data):
        try:
            caregiver = User.objects.get(email__iexact=data["caregiver_email"], role__name="caregiver")
        except User.DoesNotExist:
            raise serializers.ValidationError({"caregiver_email": "No caregiver with this email."})
        try:
            patient = User.objects.get(email__iexact=data["patient_email"], role__name="patient")
        except User.DoesNotExist:
            raise serializers.ValidationError({"patient_email": "No patient with this email."})
        data["caregiver_profile"] = caregiver.caregiver_profile
        data["patient_profile"] = patient.patient_profile
        if CaregiverAssignment.objects.filter(
            caregiver_profile=data["caregiver_profile"], patient_profile=data["patient_profile"]
        ).exists():
            raise serializers.ValidationError("This caregiver is already assigned to this patient.")
        return data

    def create(self, data):
        return CaregiverAssignment.objects.create(
            caregiver_profile=data["caregiver_profile"],
            patient_profile=data["patient_profile"],
            relationship=data.get("relationship") or None,
            receives_alerts=data["receives_alerts"],
            status="active",
            started_on=timezone.localdate(),
            assigned_by=self.context["request"].user,
        )


class HealthConditionSerializer(serializers.ModelSerializer):
    class Meta:
        model = HealthCondition
        fields = [
            "id", "condition_name", "severity", "diagnosed_on",
            "resolved_on", "notes", "notes_updated_at",
        ]
        read_only_fields = ["id", "notes_updated_at"]

    def validate(self, data):
        diagnosed = data.get("diagnosed_on")
        resolved = data.get("resolved_on")
        if diagnosed and resolved and resolved < diagnosed:
            raise serializers.ValidationError("resolved_on cannot be before diagnosed_on.")
        return data


class PatientConditionSerializer(HealthConditionSerializer):
    class Meta(HealthConditionSerializer.Meta):
        read_only_fields = ["id", "notes", "notes_updated_at"]


class AdminUserSerializer(serializers.ModelSerializer):
    role = serializers.CharField(source="role.name")

    class Meta:
        model = User
        fields = ["id", "full_name", "email", "phone_number", "role", "is_active", "created_at"]


