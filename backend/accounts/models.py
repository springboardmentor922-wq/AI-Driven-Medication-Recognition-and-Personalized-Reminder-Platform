from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models


class Role(models.Model):
    id = models.SmallAutoField(primary_key=True)
    name = models.TextField(unique=True)

    class Meta:
        managed = False
        db_table = "roles"

    def __str__(self):
        return self.name


class UserManager(BaseUserManager):
    def create_user(self, email, password=None, **extra):
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user


class User(AbstractBaseUser):
    id = models.BigAutoField(primary_key=True)
    role = models.ForeignKey(Role, on_delete=models.PROTECT)
    full_name = models.TextField()
    email = models.TextField(unique=True, blank=True, null=True)
    phone_number = models.TextField(unique=True, blank=True, null=True)
    password = models.TextField(db_column="password_hash")
    last_login = models.DateTimeField(db_column="last_login_at", blank=True, null=True)
    is_active = models.BooleanField(default=True)
    email_verified_at = models.DateTimeField(blank=True, null=True)
    phone_verified_at = models.DateTimeField(blank=True, null=True)
    timezone = models.TextField(default="UTC")
    terms_accepted_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]
    objects = UserManager()

    class Meta:
        managed = False
        db_table = "users"

class PatientProfile(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="patient_profile")
    date_of_birth = models.DateField(blank=True, null=True)
    gender = models.TextField(blank=True, null=True)
    blood_group = models.TextField(blank=True, null=True)
    emergency_contact_name = models.TextField(blank=True, null=True)
    emergency_contact_phone = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "patient_profiles"


class CaregiverProfile(models.Model):
    id = models.BigAutoField(primary_key=True)
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="caregiver_profile")
    caregiver_type = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "caregiver_profiles"


class HealthCondition(models.Model):
    id = models.BigAutoField(primary_key=True)
    patient_profile = models.ForeignKey(PatientProfile, on_delete=models.CASCADE, related_name="conditions")
    condition_name = models.TextField()
    severity = models.TextField(blank=True, null=True)
    diagnosed_on = models.DateField(blank=True, null=True)
    resolved_on = models.DateField(blank=True, null=True)
    notes = models.TextField(blank=True, null=True)
    notes_updated_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, db_column="notes_updated_by",
        blank=True, null=True, related_name="+",
    )
    notes_updated_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "health_conditions"


class CaregiverAssignment(models.Model):
    id = models.BigAutoField(primary_key=True)
    caregiver_profile = models.ForeignKey(CaregiverProfile, on_delete=models.CASCADE, related_name="assignments")
    patient_profile = models.ForeignKey(PatientProfile, on_delete=models.CASCADE, related_name="assignments")
    relationship = models.TextField(blank=True, null=True)
    status = models.TextField(default="pending")
    receives_alerts = models.BooleanField(default=True)
    assigned_by = models.ForeignKey(
        User, on_delete=models.SET_NULL, db_column="assigned_by",
        blank=True, null=True, related_name="+",
    )
    started_on = models.DateField(blank=True, null=True)
    ended_on = models.DateField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = False
        db_table = "caregiver_assignments"