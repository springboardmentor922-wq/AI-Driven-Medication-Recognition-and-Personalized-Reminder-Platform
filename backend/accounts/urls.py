from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import (
    AdminAssignmentView,
    AdminUserListView,
    AdminUserStatusView,
    CaregiverConditionDetailView,
    CaregiverConditionsView,
    MeView,
    MyConditionDetailView,
    MyConditionsView,
    MyPatientsView,
    MyProfileView,
    RegisterView,
)

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", TokenObtainPairView.as_view(), name="login"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="me"),
    path("profile/", MyProfileView.as_view(), name="my_profile"),
    path("my-patients/", MyPatientsView.as_view(), name="my_patients"),
    path("conditions/", MyConditionsView.as_view(), name="my_conditions"),
    path("conditions/<int:pk>/", MyConditionDetailView.as_view(), name="my_condition_detail"),
    path("patients/<int:patient_profile_id>/conditions/", CaregiverConditionsView.as_view(), name="cg_conditions"),
    path("patients/<int:patient_profile_id>/conditions/<int:pk>/", CaregiverConditionDetailView.as_view(), name="cg_condition_detail"),
    path("admin/assignments/", AdminAssignmentView.as_view(), name="admin_assignments"),
    path("admin/users/", AdminUserListView.as_view(), name="admin_users"),
    path("admin/users/<int:user_id>/status/", AdminUserStatusView.as_view(), name="admin_user_status"),
]