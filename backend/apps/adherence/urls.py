from django.urls import path

from apps.adherence.views import (
    CaregiverAdherenceView,
    CaregiverDashboardView,
    PatientAdherenceView,
    PatientDashboardView,
)

urlpatterns = [
    path("adherence/", PatientAdherenceView.as_view(), name="patient-adherence"),
    path("patient/dashboard/", PatientDashboardView.as_view(), name="patient-dashboard"),
    path("caregiver/adherence/", CaregiverAdherenceView.as_view(), name="caregiver-adherence"),
    path("caregiver/dashboard/", CaregiverDashboardView.as_view(), name="caregiver-dashboard"),
]
