from rest_framework import serializers

from apps.caregivers.models import CaregiverAssignment, CaregiverProfile
from apps.patients.models import PatientProfile
from apps.patients.serializers import HealthConditionSerializer


class CaregiverProfileSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(source="user.id", read_only=True)
    name = serializers.CharField(source="user.name")
    email = serializers.EmailField(source="user.email", read_only=True)
    role = serializers.CharField(source="user.role", read_only=True)

    class Meta:
        model = CaregiverProfile
        fields = [
            "id",
            "user_id",
            "name",
            "email",
            "role",
            "contact_number",
            "relationship_notes",
            "missed_dose_alerts",
            "low_stock_alerts",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "user_id", "email", "role", "created_at", "updated_at"]

    def update(self, instance, validated_data):
        user_data = validated_data.pop("user", None)
        if user_data and "name" in user_data:
            instance.user.name = user_data["name"].strip()
            instance.user.save(update_fields=["name"])
        return super().update(instance, validated_data)


class CaregiverAssignedPatientSerializer(serializers.ModelSerializer):
    """Permitted patient details visible to an assigned caregiver."""

    name = serializers.CharField(source="user.name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    age = serializers.IntegerField(read_only=True)
    health_conditions = HealthConditionSerializer(many=True, read_only=True)
    medicines = serializers.SerializerMethodField()

    class Meta:
        model = PatientProfile
        fields = [
            "id",
            "name",
            "email",
            "date_of_birth",
            "age",
            "contact_number",
            "emergency_contact",
            "blood_group",
            "health_conditions",
            "medicines",
        ]

    def get_medicines(self, obj):
        from apps.medicines.serializers import MedicineSummarySerializer

        active_meds = obj.medicines.filter(status="active").order_by("medicine_name")
        return MedicineSummarySerializer(active_meds, many=True).data


class CaregiverAssignmentSerializer(serializers.ModelSerializer):
    caregiver_name = serializers.CharField(source="caregiver.user.name", read_only=True)
    caregiver_email = serializers.EmailField(source="caregiver.user.email", read_only=True)
    patient_name = serializers.CharField(source="patient.user.name", read_only=True)
    patient_email = serializers.EmailField(source="patient.user.email", read_only=True)

    class Meta:
        model = CaregiverAssignment
        fields = [
            "id",
            "caregiver",
            "caregiver_name",
            "caregiver_email",
            "patient",
            "patient_name",
            "patient_email",
            "status",
            "assigned_at",
        ]
        read_only_fields = ["id", "assigned_at"]
