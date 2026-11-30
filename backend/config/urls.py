from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/admin/", include("apps.accounts.admin_urls")),
    path("api/patient/", include("apps.patients.urls")),
    path("api/caregiver/", include("apps.caregivers.urls")),
    path("api/medicines/", include("apps.medicines.urls")),
    path("api/", include("apps.schedules.urls")),
    path("api/prescriptions/", include("apps.prescriptions.urls")),
    path("api/stock/", include("apps.stock.urls")),
    path("api/", include("apps.adherence.urls")),
    path("api/notifications/", include("apps.notifications.urls")),
]
