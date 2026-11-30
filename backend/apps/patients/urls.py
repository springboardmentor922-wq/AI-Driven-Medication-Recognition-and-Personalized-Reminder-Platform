from django.urls import path

from apps.patients.views import (
    PatientHealthConditionDetailView,
    PatientHealthConditionListCreateView,
    PatientProfileView,
)

urlpatterns = [
    path("profile/", PatientProfileView.as_view(), name="patient-profile"),
    path("conditions/", PatientHealthConditionListCreateView.as_view(), name="patient-conditions"),
    path("conditions/<int:pk>/", PatientHealthConditionDetailView.as_view(), name="patient-condition-detail"),
]
