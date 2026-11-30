from django.urls import path

from apps.caregivers.views import (
    CaregiverAssignedPatientDetailView,
    CaregiverAssignedPatientsView,
    CaregiverProfileView,
)

urlpatterns = [
    path("profile/", CaregiverProfileView.as_view(), name="caregiver-profile"),
    path("patients/", CaregiverAssignedPatientsView.as_view(), name="caregiver-patients"),
    path("patients/<int:patient_id>/", CaregiverAssignedPatientDetailView.as_view(), name="caregiver-patient-detail"),
]
