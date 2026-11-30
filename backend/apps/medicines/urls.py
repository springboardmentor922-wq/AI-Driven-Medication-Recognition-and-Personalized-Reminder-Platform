from django.urls import path

from apps.medicines.views import (
    MedicineDetailView,
    MedicineListCreateView,
    MedicineSchedulesView,
)

urlpatterns = [
    path("", MedicineListCreateView.as_view(), name="medicine-list-create"),
    path("<int:pk>/", MedicineDetailView.as_view(), name="medicine-detail"),
    path("<int:pk>/schedules/", MedicineSchedulesView.as_view(), name="medicine-schedules"),
]
