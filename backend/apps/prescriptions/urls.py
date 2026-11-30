from django.urls import path

from apps.prescriptions.views import (
    PrescriptionConfirmView,
    PrescriptionDetailView,
    PrescriptionFileView,
    PrescriptionListView,
    PrescriptionUploadView,
)

urlpatterns = [
    path("", PrescriptionListView.as_view(), name="prescription-list"),
    path("upload/", PrescriptionUploadView.as_view(), name="prescription-upload"),
    path("<int:pk>/", PrescriptionDetailView.as_view(), name="prescription-detail"),
    path("<int:pk>/file/", PrescriptionFileView.as_view(), name="prescription-file"),
    path("<int:pk>/confirm/", PrescriptionConfirmView.as_view(), name="prescription-confirm"),
]
