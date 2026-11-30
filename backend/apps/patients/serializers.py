from rest_framework import serializers

from apps.patients.models import HealthCondition, PatientProfile


class HealthConditionSerializer(serializers.ModelSerializer):
    class Meta:
        model = HealthCondition
        fields = ["id", "condition_name", "notes", "diagnosed_date", "created_at"]
        read_only_fields = ["id", "created_at"]


class PatientProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    name = serializers.CharField(source="user.name")
    email = serializers.EmailField(source="user.email", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)
    age = serializers.IntegerField(read_only=True)
    health_conditions = HealthConditionSerializer(many=True, read_only=True)

    class Meta:
        model = PatientProfile
        fields = [
            "id",
            "user_id",
            "name",
            "email",
            "role",
            "date_of_birth",
            "age",
            "contact_number",
            "emergency_contact",
            "blood_group",
            "address",
            "upcoming_dose_reminders",
            "low_stock_alerts",
            "missed_dose_alerts",
            "health_conditions",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user_id", "email", "role", "age", "created_at", "updated_at"]

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", None)
        if user_data and "name" in user_data:
            instance.user.name = user_data["name"].strip()
            instance.user.save(update_fields=["name"])
        return super().update(instance, validated_data)
