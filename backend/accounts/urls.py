from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .views import MeView, RegisterView, MyProfileView, AdminAssignmentView, AdminUserStatusView

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", TokenObtainPairView.as_view(), name="login"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("me/", MeView.as_view(), name="me"),
    path("profile/", MyProfileView.as_view(), name="my_profile"),
    path("admin/assignments/", AdminAssignmentView.as_view(), name="admin_assignments"),
    path("admin/users/<int:user_id>/status/", AdminUserStatusView.as_view(), name="admin_user_status"),
]