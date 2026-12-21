from django.http import JsonResponse
from django.utils.deprecation import MiddlewareMixin

from rest_framework_simplejwt.authentication import JWTAuthentication

from .models import PlatformSettings


class PlatformMaintenanceMiddleware(MiddlewareMixin):

    # These endpoints must remain accessible during maintenance.
    # This allows users to authenticate and lets Admins regain access.
    EXEMPT_PATH_SUFFIXES = (
        "/login/",
        "/token/",
        "/token/refresh/",
        "/token/verify/",
    )

    def process_request(self, request):

        # Apply maintenance enforcement only to API requests.
        if not request.path.startswith("/api/"):
            return None

        # Allow CORS preflight requests.
        if request.method == "OPTIONS":
            return None

        # Keep authentication endpoints available.
        if any(
            request.path.endswith(suffix)
            for suffix in self.EXEMPT_PATH_SUFFIXES
        ):
            return None

        platform_settings = PlatformSettings.objects.filter(pk=1).first()

        # No configuration record means maintenance is disabled.
        if not platform_settings or not platform_settings.maintenance_mode:
            return None

        user = getattr(request, "user", None)

        # Django session-authenticated users.
        is_authenticated = bool(
            user and user.is_authenticated
        )

        # JWT authentication is normally performed by DRF later.
        # Authenticate here so the middleware can identify Admin users
        # before deciding whether maintenance restrictions apply.
        if not is_authenticated:
            authorization = request.headers.get("Authorization", "")

            if authorization.startswith("Bearer "):
                try:
                    jwt_authentication = JWTAuthentication()
                    authenticated = jwt_authentication.authenticate(request)

                    if authenticated:
                        user, token = authenticated
                        is_authenticated = True

                except Exception:
                    # Invalid or expired tokens are not treated as
                    # authenticated Admin sessions.
                    is_authenticated = False

        # Preserve access for authenticated Admin users.
        if is_authenticated:
            try:
                if user.user_profile.role.name == "admin":
                    return None
            except (AttributeError, TypeError):
                pass

        return JsonResponse(
            {
                "detail": (
                    platform_settings.maintenance_message
                    or "PillSync is temporarily under maintenance. Please try again later."
                ),
                "code": "maintenance_mode",
            },
            status=503,
        )