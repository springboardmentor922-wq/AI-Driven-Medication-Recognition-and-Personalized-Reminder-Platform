from django.urls import path

from apps.stock.views import PatientStockListView, PatientStockUpdateView

urlpatterns = [
    path("", PatientStockListView.as_view(), name="patient-stock-list"),
    path("<int:pk>/", PatientStockUpdateView.as_view(), name="patient-stock-update"),
]
