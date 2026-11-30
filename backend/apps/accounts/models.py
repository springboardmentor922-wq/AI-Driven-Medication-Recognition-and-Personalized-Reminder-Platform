from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models


class Role(models.Model):
    """Lookup table for system roles: patient, caregiver, and admin."""

    PATIENT = "patient"
    CAREGIVER = "caregiver"
    ADMIN = "admin"

    ROLE_CHOICES = [
        (PATIENT, "Patient"),
        (CAREGIVER, "Caregiver"),
        (ADMIN, "Admin"),
    ]

    role_name = models.CharField(max_length=32, unique=True, choices=ROLE_CHOICES)
    description = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "roles"
        ordering = ["role_name"]

    def __str__(self) -> str:
        return self.role_name


class UserManager(BaseUserManager):
    """Custom manager using email as the unique authentication identifier."""

    def create_user(self, email: str, name: str, password: str | None = None, role: str = Role.PATIENT, **extra_fields):
        if not email:
            raise ValueError("Users must have an email address.")
        email = self.normalize_email(email).lower()
        role_obj, _ = Role.objects.get_or_create(role_name=role)
        user = self.model(
            email=email,
            name=name.strip(),
            role=role,
            role_ref=role_obj,
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email: str, name: str, password: str, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        return self.create_user(email=email, name=name, password=password, role=Role.ADMIN, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """Primary user account supporting Patient, Caregiver, and Admin roles."""

    ROLE_CHOICES = Role.ROLE_CHOICES

    name = models.CharField(max_length=150)
    email = models.EmailField(unique=True, db_index=True)
    role = models.CharField(max_length=32, choices=ROLE_CHOICES, default=Role.PATIENT, db_index=True)
    role_ref = models.ForeignKey(
        Role,
        on_delete=models.PROTECT,
        related_name="users",
        null=True,
        blank=True,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]

    class Meta:
        db_table = "users"
        ordering = ["-created_at"]

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        if not self.role_ref_id and self.role:
            role_obj, _ = Role.objects.get_or_create(role_name=self.role)
            self.role_ref = role_obj
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.email} - {self.role})"
