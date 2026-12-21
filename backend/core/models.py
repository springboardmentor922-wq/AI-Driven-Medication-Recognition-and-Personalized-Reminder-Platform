import hashlib
from django.conf import settings
from django.db import models


# =====================================================
# 1. ROLE MODEL
# =====================================================

class Role(models.Model):

    ROLE_CHOICES = [
        ("patient", "Patient"),
        ("caregiver", "Caregiver"),
        ("admin", "Admin"),
    ]

    name = models.CharField(
        max_length=20,
        choices=ROLE_CHOICES,
        unique=True
    )

    description = models.CharField(
        max_length=255,
        blank=True
    )

    def __str__(self):
        return self.get_name_display()


# =====================================================
# 2. USER PROFILE MODEL
# =====================================================

class UserProfile(models.Model):

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="user_profile"
    )

    role = models.ForeignKey(
        Role,
        on_delete=models.PROTECT,
        related_name="users"
    )

    phone_number = models.CharField(
        max_length=15,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user.username} - {self.role.name}"


# =====================================================
# 3. PATIENT PROFILE MODEL
# =====================================================

class PatientProfile(models.Model):

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="patient_profile"
    )

    date_of_birth = models.DateField(
        null=True,
        blank=True
    )

    address = models.TextField(blank=True)

    emergency_contact = models.CharField(
        max_length=15,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Patient: {self.user.username}"


# =====================================================
# 4. CAREGIVER PROFILE MODEL
# =====================================================

class CaregiverProfile(models.Model):

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="caregiver_profile"
    )

    relationship = models.CharField(
        max_length=100,
        blank=True
    )

    address = models.TextField(blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Caregiver: {self.user.username}"


# =====================================================
# 5. CAREGIVER ASSIGNMENT MODEL
# =====================================================

class CaregiverAssignment(models.Model):

    STATUS_CHOICES = [
    ("pending", "Pending"),
    ("active", "Active"),
    ("rejected", "Rejected"),
    ("revoked", "Revoked"),
]

    patient = models.ForeignKey(
        PatientProfile,
        on_delete=models.CASCADE,
        related_name="caregiver_assignments"
    )

    caregiver = models.ForeignKey(
        CaregiverProfile,
        on_delete=models.CASCADE,
        related_name="patient_assignments"
    )

    status = models.CharField(
        max_length=12,
        choices=STATUS_CHOICES,
        default="pending"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["patient", "caregiver"],
                name="unique_patient_caregiver_assignment"
            )
        ]

    def __str__(self):
        return (
            f"{self.caregiver.user.username} -> "
            f"{self.patient.user.username}"
        )


# =====================================================
# 6. HEALTH CONDITION MODEL
# =====================================================

class HealthCondition(models.Model):

    patient = models.ForeignKey(
        PatientProfile,
        on_delete=models.CASCADE,
        related_name="health_conditions"
    )

    condition_name = models.CharField(max_length=150)

    description = models.TextField(blank=True)

    diagnosed_date = models.DateField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return (
            f"{self.condition_name} - "
            f"{self.patient.user.username}"
        )


# =====================================================
# EXISTING PILL SYNC MEDICINE MODELS
# =====================================================

class Medicine(models.Model):

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="medicines"
    )

    name = models.CharField(max_length=160)
    strength = models.CharField(max_length=80, blank=True)
    form = models.CharField(max_length=60, blank=True)
    instructions = models.TextField(blank=True)
    stock_quantity = models.PositiveIntegerField(default=0)
    # Refill Engine configuration
    low_stock_threshold = models.PositiveIntegerField(default=5)
    refill_reminder_days = models.PositiveSmallIntegerField(default=5)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name


class DosageSchedule(models.Model):

    medicine = models.ForeignKey(
        Medicine,
        on_delete=models.CASCADE,
        related_name="schedules"
    )

    times = models.JSONField(default=list)
    # Number of tablets/capsules/units consumed per scheduled dose
    quantity_per_dose = models.PositiveIntegerField(default=1)
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.medicine.name}: {self.times}"


class ScheduledDose(models.Model):

    STATUS_CHOICES = [
        ("pending", "Pending"),
        ("taken", "Taken"),
        ("skipped", "Skipped"),
    ]

    schedule = models.ForeignKey(
        DosageSchedule,
        on_delete=models.CASCADE,
        related_name="doses"
    )

    due_at = models.DateTimeField()

    status = models.CharField(
        max_length=12,
        choices=STATUS_CHOICES,
        default="pending"
    )

    logged_at = models.DateTimeField(
        null=True,
        blank=True
    )
    
    reminder_sent_at = models.DateTimeField(
        null=True,
        blank=True
    )

    missed_notified_at = models.DateTimeField(
        null=True,
        blank=True
    )

    snoozed_until = models.DateTimeField(
        null=True,
        blank=True
    )

    snooze_count = models.PositiveSmallIntegerField(
        default=0
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["schedule", "due_at"],
                name="unique_schedule_dose_time"
            )
        ]

        ordering = ["due_at"]

    def __str__(self):
        return f"{self.schedule.medicine.name} - {self.due_at}"

# =====================================================
# REFILL ENGINE - STOCK TRANSACTION LEDGER
# =====================================================

class StockTransaction(models.Model):

    TRANSACTION_CHOICES = [
        ("initial", "Initial Stock"),
        ("consumption", "Dose Consumption"),
        ("refill", "Medicine Refill"),
        ("adjustment", "Manual Adjustment"),
    ]

    medicine = models.ForeignKey(
        Medicine,
        on_delete=models.CASCADE,
        related_name="stock_transactions"
    )

    transaction_type = models.CharField(
        max_length=20,
        choices=TRANSACTION_CHOICES
    )

    # Always store the absolute quantity moved.
    quantity = models.PositiveIntegerField()

    stock_before = models.PositiveIntegerField()

    stock_after = models.PositiveIntegerField()

    # One dose can produce at most one consumption transaction.
    related_dose = models.OneToOneField(
        ScheduledDose,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_transaction"
    )

    notes = models.TextField(blank=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="stock_transactions"
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["medicine", "-created_at"],
                name="stock_med_created_idx"
            ),
            models.Index(
                fields=["transaction_type", "-created_at"],
                name="stock_type_created_idx"
            ),
        ]

    def __str__(self):
        return (
            f"{self.medicine.name} - "
            f"{self.transaction_type} - "
            f"{self.quantity}"
        )

# =====================================================
# PUSH NOTIFICATION DEVICE REGISTRATION
# =====================================================

class DeviceToken(models.Model):

    PLATFORM_CHOICES = [
        ("web", "Web"),
        ("android", "Android"),
        ("ios", "iOS"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="push_devices"
    )

    token = models.CharField(
        max_length=512,
        unique=True
    )

    platform = models.CharField(
        max_length=20,
        choices=PLATFORM_CHOICES,
        default="web"
    )

    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return f"{self.user.email} - {self.platform}"


# =====================================================
# PERSISTENT NOTIFICATION EVENTS
# =====================================================

class NotificationEvent(models.Model):

    TYPE_CHOICES = [
        ("medicine_reminder", "Medicine Reminder"),
        ("missed_dose", "Missed Dose"),
        ("snoozed_reminder", "Snoozed Reminder"),
        ("schedule_update", "Schedule Update"),
        ("dose_taken", "Dose Taken"),
        ("caregiver_alert", "Caregiver Alert"),
        ("dose_skipped", "Dose Skipped"),
        ("low_stock", "Low Stock Alert"),
        ("refill_reminder", "Medicine Refill Reminder"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notification_events"
    )

    notification_type = models.CharField(
        max_length=40,
        choices=TYPE_CHOICES
    )

    title = models.CharField(max_length=200)

    message = models.TextField()

    # Additional information for the frontend.
    data = models.JSONField(default=dict, blank=True)

    # Optional association with a scheduled dose.
    related_dose = models.ForeignKey(
        ScheduledDose,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notification_events"
    )

    is_read = models.BooleanField(default=False)

    # Prevents duplicate notification creation.
    dedupe_key = models.CharField(
        max_length=255,
        unique=True,
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.user.email} - {self.notification_type}"
# =====================================================
# GOOGLE CALENDAR INTEGRATION
# =====================================================

class GoogleCalendarConnection(models.Model):

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="google_calendar_connection"
    )

    # Encrypted Google OAuth refresh token
    refresh_token_encrypted = models.TextField()

    calendar_id = models.CharField(
        max_length=255,
        default="primary"
    )

    scopes = models.JSONField(
        default=list,
        blank=True
    )

    connected_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Google Calendar - {self.user.username}"


class GoogleCalendarEvent(models.Model):

    connection = models.ForeignKey(
        GoogleCalendarConnection,
        on_delete=models.CASCADE,
        related_name="calendar_events"
    )

    schedule = models.ForeignKey(
        "DosageSchedule",
        on_delete=models.CASCADE,
        related_name="google_calendar_events"
    )

    # One Google Calendar event for each dosage time
    scheduled_time = models.CharField(max_length=5)

    google_event_id = models.CharField(
        max_length=255,
        unique=True
    )

    html_link = models.URLField(
        blank=True,
        null=True
    )

    last_synced_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["schedule", "scheduled_time"],
                name="unique_google_event_per_schedule_time"
            )
        ]

    def __str__(self):
        return (
            f"Google Event - Schedule {self.schedule_id} "
            f"at {self.scheduled_time}"
        )

# =====================================================
# ADMIN MODULE 1: PLATFORM ACTIVITY / AUDIT LOG
# =====================================================

class PlatformActivityLog(models.Model):

    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="platform_activities"
    )

    action = models.CharField(max_length=100)

    description = models.TextField()

    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="targeted_platform_activities"
    )

    metadata = models.JSONField(
        default=dict,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["-created_at"],
                name="platform_activity_date_idx"
            ),
            models.Index(
                fields=["action"],
                name="platform_activity_action_idx"
            ),
        ]

    def __str__(self):
        return f"{self.action} - {self.created_at}"


# =====================================================
# ADMIN MODULE 2: GLOBAL NOTIFICATION SETTINGS
# =====================================================

class PlatformNotificationSettings(models.Model):

    # Singleton record: only one global configuration.
    id = models.PositiveSmallIntegerField(
        primary_key=True,
        default=1,
        editable=False
    )

    # Delivery channels
    email_enabled = models.BooleanField(default=True)
    push_enabled = models.BooleanField(default=True)

    # Notification categories
    medicine_reminders_enabled = models.BooleanField(default=True)
    missed_dose_enabled = models.BooleanField(default=True)
    snoozed_reminders_enabled = models.BooleanField(default=True)
    dose_status_updates_enabled = models.BooleanField(default=True)
    caregiver_alerts_enabled = models.BooleanField(default=True)
    low_stock_alerts_enabled = models.BooleanField(default=True)
    refill_reminders_enabled = models.BooleanField(default=True)
    schedule_updates_enabled = models.BooleanField(default=True)

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_notification_settings"
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Platform Notification Settings"
        verbose_name_plural = "Platform Notification Settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def __str__(self):
        return "Global Notification Settings"


# =====================================================
# ADMIN MODULE 3: PLATFORM SYSTEM SETTINGS
# =====================================================

class PlatformSettings(models.Model):

    # Singleton record: only one global configuration.
    id = models.PositiveSmallIntegerField(
        primary_key=True,
        default=1,
        editable=False
    )

    maintenance_mode = models.BooleanField(default=False)

    maintenance_message = models.TextField(
        default="PillSync is temporarily under maintenance. Please try again later.",
        blank=True
    )

    allow_patient_registration = models.BooleanField(default=True)

    allow_caregiver_registration = models.BooleanField(default=True)

    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_platform_settings"
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Platform Settings"
        verbose_name_plural = "Platform Settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def __str__(self):
        return "Global Platform Settings"


class AdminInvitation(models.Model):
    email = models.EmailField(db_index=True)
    code_hash = models.CharField(max_length=64, unique=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_admin_invitations"
    )

    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["email", "expires_at"]),
        ]

    def __str__(self):
        return f"Admin invitation for {self.email}"

    @staticmethod
    def hash_code(code):
        return hashlib.sha256(
            code.strip().upper().encode("utf-8")
        ).hexdigest()

    @property
    def is_used(self):
        return self.used_at is not None

class PasswordResetOTP(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="password_reset_otps"
    )

    otp_hash = models.CharField(max_length=256)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    is_used = models.BooleanField(default=False)

    def __str__(self):
        return f"Password reset OTP - {self.user.email}"