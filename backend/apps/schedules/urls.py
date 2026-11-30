from django.urls import path

from apps.schedules.views import (
    CaregiverSchedulesView,
    CaregiverSendReminderView,
    MarkDoseTakenView,
    MedicationScheduleDetailView,
    MedicationScheduleListCreateView,
    PatientDailyDosesView,
    PatientDoseHistoryView,
)
from apps.stock.views import CaregiverStockListView

urlpatterns = [
    path("schedules/", MedicationScheduleListCreateView.as_view(), name="schedule-list-create"),
    path("schedules/<int:pk>/", MedicationScheduleDetailView.as_view(), name="schedule-detail"),
    path("doses/", PatientDailyDosesView.as_view(), name="patient-daily-doses"),
    path("doses/<int:pk>/taken/", MarkDoseTakenView.as_view(), name="dose-mark-taken"),
    path("dose-history/", PatientDoseHistoryView.as_view(), name="patient-dose-history"),
    path("caregiver/schedules/", CaregiverSchedulesView.as_view(), name="caregiver-schedules"),
    path("caregiver/reminders/", CaregiverSendReminderView.as_view(), name="caregiver-send-reminder"),
    path("caregiver/stock/", CaregiverStockListView.as_view(), name="caregiver-stock"),
]
