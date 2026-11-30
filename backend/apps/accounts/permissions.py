from rest_framework.permissions import BasePermission

from apps.accounts.models import Role


class IsPatient(BasePermission):
    """Allow access only to authenticated Patient users."""

    message = "Only patients can access this resource."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == Role.PATIENT)


class IsCaregiver(BasePermission):
    """Allow access only to authenticated Caregiver users."""

    message = "Only caregivers can access this resource."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == Role.CAREGIVER)


class IsAdminRole(BasePermission):
    """Allow access only to authenticated Administrator users."""

    message = "Administrator privileges are required."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and (request.user.role == Role.ADMIN or request.user.is_superuser)
        )
