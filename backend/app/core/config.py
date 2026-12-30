from pathlib import Path
from typing import Annotated
from typing import Literal

from pydantic import AliasChoices, Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from sqlalchemy import URL, make_url

_ENV_FILE = Path(__file__).resolve().parent.parent.parent / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        env_prefix="PILLSYNC_",
        populate_by_name=True,
        extra="ignore",
    )

    environment: Literal["development", "production"] = "development"
    database_url_override: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("DATABASE_URL", "PILLSYNC_DATABASE_URL"),
    )
    db_sslmode: Literal["disable", "allow", "prefer", "require", "verify-ca", "verify-full"] = Field(
        default="prefer",
        validation_alias=AliasChoices("DB_SSLMODE", "PILLSYNC_DB_SSLMODE"),
    )
    db_user: str | None = Field(
        default=None,
        validation_alias=AliasChoices("DB_USER", "PILLSYNC_DB_USER"),
    )
    db_password: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("DB_PASSWORD", "PILLSYNC_DB_PASSWORD"),
    )
    db_host: str = Field(
        default="localhost",
        validation_alias=AliasChoices("DB_HOST", "PILLSYNC_DB_HOST"),
    )
    db_port: int = Field(
        default=5432,
        ge=1,
        le=65535,
        validation_alias=AliasChoices("DB_PORT", "PILLSYNC_DB_PORT"),
    )
    db_name: str = Field(
        default="pillsync",
        validation_alias=AliasChoices("DB_NAME", "PILLSYNC_DB_NAME"),
    )
    jwt_secret_key: str = "local-development-only-change-before-deploying"
    access_token_expire_minutes: int = Field(default=30, gt=0, le=1440)
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]
    firebase_credentials_file: str | None = None
    refill_reminder_lead_days: int = Field(
        default=7, ge=1, le=30,
        validation_alias=AliasChoices("REFILL_REMINDER_LEAD_DAYS", "PILLSYNC_REFILL_REMINDER_LEAD_DAYS"),
    )
    refill_notification_retry_minutes: int = Field(
        default=15, ge=1, le=1440,
        validation_alias=AliasChoices("REFILL_NOTIFICATION_RETRY_MINUTES", "PILLSYNC_REFILL_NOTIFICATION_RETRY_MINUTES"),
    )
    refill_notification_max_attempts: int = Field(
        default=4, ge=1, le=10,
        validation_alias=AliasChoices("REFILL_NOTIFICATION_MAX_ATTEMPTS", "PILLSYNC_REFILL_NOTIFICATION_MAX_ATTEMPTS"),
    )
    firebase_project_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("FIREBASE_PROJECT_ID", "PILLSYNC_FIREBASE_PROJECT_ID"),
    )
    firebase_private_key_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("FIREBASE_PRIVATE_KEY_ID", "PILLSYNC_FIREBASE_PRIVATE_KEY_ID"),
    )
    firebase_private_key: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("FIREBASE_PRIVATE_KEY", "PILLSYNC_FIREBASE_PRIVATE_KEY"),
    )
    firebase_client_email: str | None = Field(
        default=None,
        validation_alias=AliasChoices("FIREBASE_CLIENT_EMAIL", "PILLSYNC_FIREBASE_CLIENT_EMAIL"),
    )
    firebase_client_id: str | None = Field(
        default=None,
        validation_alias=AliasChoices("FIREBASE_CLIENT_ID", "PILLSYNC_FIREBASE_CLIENT_ID"),
    )
    # Retained for backward compatibility with existing .env files; not used by the
    # service-account dict.  The standard field name is client_x509_cert_url.
    firebase_client_uri: str | None = Field(
        default=None,
        validation_alias=AliasChoices("FIREBASE_CLIENT_URI", "PILLSYNC_FIREBASE_CLIENT_URI"),
    )
    firebase_auth_uri: str | None = Field(
        default="https://accounts.google.com/o/oauth2/auth",
        validation_alias=AliasChoices("FIREBASE_AUTH_URI", "PILLSYNC_FIREBASE_AUTH_URI"),
    )
    firebase_token_uri: str | None = Field(
        default="https://oauth2.googleapis.com/token",
        validation_alias=AliasChoices("FIREBASE_TOKEN_URI", "PILLSYNC_FIREBASE_TOKEN_URI"),
    )
    firebase_auth_provider_x509_cert_url: str | None = Field(
        default="https://www.googleapis.com/oauth2/v1/certs",
        validation_alias=AliasChoices(
            "FIREBASE_AUTH_PROVIDER_X509_CERT_URL",
            "PILLSYNC_FIREBASE_AUTH_PROVIDER_X509_CERT_URL",
        ),
    )
    firebase_client_x509_cert_url: str | None = Field(
        default=None,
        validation_alias=AliasChoices(
            "FIREBASE_CLIENT_X509_CERT_URL",
            "PILLSYNC_FIREBASE_CLIENT_X509_CERT_URL",
        ),
    )
    smtp_host: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_HOST", "PILLSYNC_SMTP_HOST"),
    )
    smtp_port: int = Field(
        default=587,
        ge=1,
        le=65535,
        validation_alias=AliasChoices("SMTP_PORT", "PILLSYNC_SMTP_PORT"),
    )
    smtp_user: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_USER", "PILLSYNC_SMTP_USER"),
    )
    smtp_password: SecretStr | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_PASSWORD", "PILLSYNC_SMTP_PASSWORD"),
    )
    smtp_from_email: str | None = Field(
        default=None,
        validation_alias=AliasChoices("SMTP_FROM_EMAIL", "PILLSYNC_SMTP_FROM_EMAIL"),
    )
    smtp_from_name: str = Field(
        default="PillSync",
        validation_alias=AliasChoices("SMTP_FROM_NAME", "PILLSYNC_SMTP_FROM_NAME"),
    )
    google_oauth_client_id: str | None = None
    google_oauth_client_secret: SecretStr | None = None
    google_oauth_redirect_uri: str | None = None
    google_calendar_token_encryption_key: SecretStr | None = None
    google_calendar_frontend_url: str = "http://localhost:5173/patient"
    google_calendar_timezone: str = "UTC"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, origins: str | list[str]) -> list[str]:
        if isinstance(origins, str):
            value = origins.strip()
            if value.startswith("["):
                import json

                origins = json.loads(value)
            else:
                origins = value.split(",")
        return origins

    @field_validator("cors_origins")
    @classmethod
    def normalize_cors_origins(cls, origins: list[str]) -> list[str]:
        normalized = list(dict.fromkeys(origin.strip().rstrip("/") for origin in origins))
        if not normalized or any(not origin for origin in normalized):
            raise ValueError("PILLSYNC_CORS_ORIGINS must contain at least one valid origin.")
        return normalized

    @property
    def database_url(self) -> URL:
        if self.database_url_override is not None:
            raw_url = self.database_url_override.get_secret_value().strip()
            if not raw_url:
                raise ValueError("DATABASE_URL cannot be blank.")
            url = make_url(raw_url)
            if url.drivername in {"postgres", "postgresql"}:
                url = url.set(drivername="postgresql+psycopg")
            if url.drivername != "postgresql+psycopg":
                raise ValueError("DATABASE_URL must point to PostgreSQL.")
            query = dict(url.query)
            query["sslmode"] = self.db_sslmode
            return url.set(query=query)

        if not self.db_user or self.db_password is None:
            raise ValueError(
                "Set DB_USER and DB_PASSWORD before connecting to PostgreSQL."
            )
        password = self.db_password.get_secret_value()
        if not password:
            raise ValueError("DB_PASSWORD cannot be blank.")
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.db_user,
            password=password,
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
            query={"sslmode": self.db_sslmode},
        )

    @property
    def firebase_service_account_info(self) -> dict[str, str] | None:
        if not self.firebase_project_id or self.firebase_private_key is None:
            return None
        private_key = self.firebase_private_key.get_secret_value()
        if not private_key:
            return None
        return {
            "type": "service_account",
            "project_id": self.firebase_project_id,
            "private_key_id": self.firebase_private_key_id or "",
            "private_key": private_key.replace("\\n", "\n"),
            "client_email": self.firebase_client_email or "",
            "client_id": self.firebase_client_id or "",
            "auth_uri": self.firebase_auth_uri,
            "token_uri": self.firebase_token_uri,
            "auth_provider_x509_cert_url": self.firebase_auth_provider_x509_cert_url,
            "client_x509_cert_url": self.firebase_client_x509_cert_url or "",
        }

    @property
    def email_notifications_enabled(self) -> bool:
        return bool(
            self.smtp_host
            and self.smtp_user
            and self.smtp_password is not None
            and self.smtp_from_email
        )

    @model_validator(mode="after")
    def validate_production_secret(self) -> "Settings":
        if self.environment == "production" and (
            self.jwt_secret_key == "local-development-only-change-before-deploying"
            or len(self.jwt_secret_key) < 32
        ):
            raise ValueError(
                "Set PILLSYNC_JWT_SECRET_KEY to a random secret of at least 32 characters in production."
            )
        if self.environment == "production" and any(
            origin == "*" or not origin.startswith("https://")
            for origin in self.cors_origins
        ):
            raise ValueError(
                "Production CORS origins must be explicit HTTPS origins; wildcard and HTTP origins are not allowed."
            )
        if self.environment == "production" and self.db_sslmode not in {
            "require", "verify-ca", "verify-full"
        }:
            raise ValueError(
                "Production PostgreSQL connections must use TLS; set PILLSYNC_DB_SSLMODE=require or stronger."
            )
        return self


settings = Settings()
