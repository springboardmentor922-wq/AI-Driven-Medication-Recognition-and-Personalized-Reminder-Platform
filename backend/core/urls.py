
from django.urls import path, include
from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenRefreshView

from .views import (
    RegisterView,
    EmailTokenObtainPairView,
    MedicineViewSet,
    ScheduleViewSet,
    TodayDosesView,
    DoseLogView,
    AdherenceView,
    OCRExtractView,
    MedicineInformationView,
    MyProfileView,
    HealthConditionViewSet,
    CaregiverRequestCreateView,
    PatientAssignmentListView,
    PatientAssignmentActionView,
    CaregiverPatientListView,
    CaregiverPatientMedicinesView,
    CaregiverPatientTodayDosesView,
    CaregiverPatientAdherenceView,
    DeviceTokenRegisterView,
    DeviceTokenStatusView,
    DeviceTokenUnregisterView,
    NotificationHistoryView,
    NotificationMarkReadView,
    NotificationMarkAllReadView,
    DoseSnoozeView,
    PatientSearchView,
    GoogleCalendarConnectView,
    GoogleCalendarCallbackView,
    GoogleCalendarStatusView,
    GoogleCalendarSyncView,
    GoogleCalendarDisconnectView,
    RegisterView,
    EmailTokenObtainPairView,
    GoogleSignInView,
    RefillPredictionsView,
    RecordMedicineRefillView,
    ManualStockAdjustmentView,
    StockTransactionHistoryView,
    CaregiverPatientRefillPredictionsView,
    CaregiverPatientStockTransactionsView,
    AdminDashboardView,
    AdminUserListView,
    AdminUserStatusView,
    AdminAssignmentListView,
    AdminAssignmentStatusView,
    AdminActivityListView,
    AdminNotificationSettingsView,
    AdminAnalyticsView,
    AdminSystemSettingsView,
    ReportDownloadActivityView,
    AdminInvitationCreateView,
    PasswordResetRequestOTPView,
    PasswordResetConfirmView,

)

router = DefaultRouter()

router.register("medicines", MedicineViewSet, basename="medicine")
router.register("schedules", ScheduleViewSet, basename="schedule")
router.register(
    "health-conditions",
    HealthConditionViewSet,
    basename="health-condition"
)
urlpatterns = [
    # Authentication
    path("auth/register/", RegisterView.as_view()),
    path("auth/token/", EmailTokenObtainPairView.as_view()),
    path("auth/token/refresh/", TokenRefreshView.as_view()),
    path("auth/google/", GoogleSignInView.as_view()),
    path("profile/me/", MyProfileView.as_view()),
    # Medication and dosage APIs
    path("doses/today/", TodayDosesView.as_view()),
    path("doses/<int:pk>/log/", DoseLogView.as_view()),

    # Analytics and OCR
    path("analytics/adherence/", AdherenceView.as_view()),
    path("ocr/extract/", OCRExtractView.as_view()),
    path("medicines/information/", MedicineInformationView.as_view(), name="medicine-information"),
    # Medicine and schedule routers
    path("", include(router.urls)),
    # Caregiver and patient authorization
path(
    "caregiver/request/",
    CaregiverRequestCreateView.as_view()
    
),

path(
    "patient/caregiver-requests/",
    PatientAssignmentListView.as_view()
),

path(
    "patient/caregiver-requests/<int:pk>/",
    PatientAssignmentActionView.as_view()
),

path(
    "caregiver/patients/",
    CaregiverPatientListView.as_view()
),
path(
    "caregiver/patients/<int:patient_id>/medicines/",
    CaregiverPatientMedicinesView.as_view()
),

path(
    "caregiver/patients/<int:patient_id>/doses/today/",
    CaregiverPatientTodayDosesView.as_view()
),

path(
    "caregiver/patients/<int:patient_id>/adherence/",
    CaregiverPatientAdherenceView.as_view()
),
path(
    "caregiver/search-patients/",
    PatientSearchView.as_view(),
    name="caregiver-search-patients"
),
path(
    "auth/password-reset/request-otp/",
    PasswordResetRequestOTPView.as_view(),
    name="password-reset-request-otp"
),

path(
    "auth/password-reset/confirm/",
    PasswordResetConfirmView.as_view(),
    name="password-reset-confirm"
),
# =====================================================
# PUSH NOTIFICATION APIs
# =====================================================

path(
    "notifications/devices/register/",
    DeviceTokenRegisterView.as_view(),
    name="device-token-register"
),

path(
    "notifications/devices/unregister/",
    DeviceTokenUnregisterView.as_view(),
    name="device-token-unregister"
),

path(
    "notifications/",
    NotificationHistoryView.as_view(),
    name="notification-history"
),

path(
    "notifications/<int:pk>/read/",
    NotificationMarkReadView.as_view(),
    name="notification-mark-read"
),

path(
    "notifications/read-all/",
    NotificationMarkAllReadView.as_view(),
    name="notification-mark-all-read"
),
path(
    "doses/<int:pk>/snooze/",
    DoseSnoozeView.as_view(),
    name="dose-snooze",
),
path(
    "notifications/devices/status/",
    DeviceTokenStatusView.as_view(),
    name="device-token-status"
),

    # =====================================================
    # GOOGLE CALENDAR APIs
    # =====================================================

    path(
        "google-calendar/connect/",
        GoogleCalendarConnectView.as_view(),
        name="google-calendar-connect"
    ),

    path(
        "google-calendar/callback/",
        GoogleCalendarCallbackView.as_view(),
        name="google-calendar-callback"
    ),

    path(
        "google-calendar/status/",
        GoogleCalendarStatusView.as_view(),
        name="google-calendar-status"
    ),

    path(
        "google-calendar/sync/",
        GoogleCalendarSyncView.as_view(),
        name="google-calendar-sync"
    ),

    path(
        "google-calendar/disconnect/",
        GoogleCalendarDisconnectView.as_view(),
        name="google-calendar-disconnect"
    ),
    path(
    "refills/predictions/",
    RefillPredictionsView.as_view(),
    name="refill-predictions"
    ),
    path(
    "refills/record/",
    RecordMedicineRefillView.as_view(),
    name="record-medicine-refill"
),
path(
    "stock/adjust/",
    ManualStockAdjustmentView.as_view(),
    name="manual-stock-adjustment"
),
path(
    "stock/transactions/",
    StockTransactionHistoryView.as_view(),
    name="stock-transaction-history"
),
# =====================================================
# CAREGIVER REFILL ENGINE APIs
# =====================================================

path(
    "caregiver/patients/<int:patient_id>/refills/predictions/",
    CaregiverPatientRefillPredictionsView.as_view(),
    name="caregiver-patient-refill-predictions"
),

path(
    "caregiver/patients/<int:patient_id>/stock/transactions/",
    CaregiverPatientStockTransactionsView.as_view(),
    name="caregiver-patient-stock-transactions"
),

# =====================================================
# ADMIN API ROUTES
# =====================================================

path(
    "admin/dashboard/",
    AdminDashboardView.as_view(),
    name="admin-dashboard",
),

path(
    "admin/users/",
    AdminUserListView.as_view(),
    name="admin-users",
),

path(
    "admin/users/<int:user_id>/status/",
    AdminUserStatusView.as_view(),
    name="admin-user-status",
),

path(
    "admin/assignments/",
    AdminAssignmentListView.as_view(),
    name="admin-assignments",
),

path(
    "admin/assignments/<int:assignment_id>/status/",
    AdminAssignmentStatusView.as_view(),
    name="admin-assignment-status",
),

path(
    "admin/activities/",
    AdminActivityListView.as_view(),
    name="admin-activities",
),

path(
    "admin/notification-settings/",
    AdminNotificationSettingsView.as_view(),
    name="admin-notification-settings",
),

path(
    "admin/analytics/",
    AdminAnalyticsView.as_view(),
    name="admin-analytics",
),

path(
    "admin/system/",
    AdminSystemSettingsView.as_view(),
    name="admin-system-settings",
),
path(
    "admin/invitations/",
    AdminInvitationCreateView.as_view(),
    name="admin-invitation-create",
),
path(
    "activity/report-download/",
    ReportDownloadActivityView.as_view(),
    name="report-download-activity",
),
]
