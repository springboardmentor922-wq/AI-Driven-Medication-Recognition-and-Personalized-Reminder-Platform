
from rest_framework.permissions import BasePermission


class IsAdminUser(BasePermission):
    """
    Allows access only to authenticated users
    whose PillSync profile role is admin.
    """

    message = "You do not have permission to access Admin resources."

    def has_permission(self, request, view):
        user = request.user

        if not user or not user.is_authenticated:
            return False

        try:
            return user.user_profile.role.name == "admin"
        except (AttributeError, TypeError):
            return False
