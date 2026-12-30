from functools import lru_cache

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict
from typing import Annotated


class Settings(BaseSettings):
    app_environment: str = "development"
    database_url: str = "postgresql+psycopg://pillsync:pillsync@localhost:5432/pillsync"
    jwt_secret: str = "development-only-change-this-secret-before-deployment"
    jwt_expire_minutes: int = 30
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    auto_create_schema: bool = False
    firebase_project_id: str | None = None
    firebase_service_account_file: str | None = None

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @field_validator("jwt_secret")
    @classmethod
    def validate_jwt_secret(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("JWT_SECRET must contain at least 32 characters")
        return value

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("jwt_expire_minutes")
    @classmethod
    def validate_token_lifetime(cls, value: int) -> int:
        if value < 1 or value > 1440:
            raise ValueError("JWT_EXPIRE_MINUTES must be between 1 and 1440")
        return value

    @model_validator(mode="after")
    def reject_development_secret_in_production(self) -> "Settings":
        if self.app_environment.lower() == "production" and self.jwt_secret == "development-only-change-this-secret-before-deployment":
            raise ValueError("Set a unique JWT_SECRET before running in production")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()