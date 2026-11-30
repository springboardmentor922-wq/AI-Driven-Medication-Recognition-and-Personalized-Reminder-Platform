from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from .models import CaregiverProfile, PatientProfile, Role, User, HealthCondition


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

