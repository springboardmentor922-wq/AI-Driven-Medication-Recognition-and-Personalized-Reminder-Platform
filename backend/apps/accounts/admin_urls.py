from django.urls import path

from apps.accounts.views import AdminUserDetailView, AdminUserListCreateView
from apps.caregivers.views import (
    AdminAssignmentDetailView,
    AdminAssignmentListCreateView,
    AdminCaregiverListView,
    AdminPatientListView,
)

urlpatterns = [
    path("users/", AdminUserListCreateView.as_view(), name="admin-users"),
    path("users/<int:pk>/", AdminUserDetailView.as_view(), name="admin-user-detail"),
    path("patients/", AdminPatientListView.as_view(), name="admin-patients"),
    path("caregivers/", AdminCaregiverListView.as_view(), name="admin-caregivers"),
    path("assignments/", AdminAssignmentListCreateView.as_view(), name="admin-assignments"),
    path("assignments/<int:pk>/", AdminAssignmentDetailView.as_view(), name="admin-assignment-detail"),
]
