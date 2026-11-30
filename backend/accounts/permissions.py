from rest_framework.permissions import BasePermission


class HasRole(BasePermission):
    role_name = None

    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.role.name == self.role_name
        )


class IsPatient(HasRole):
    role_name = "patient"


class IsCaregiver(HasRole):
    role_name = "caregiver"


class IsAdmin(HasRole):
    role_name = "admin"