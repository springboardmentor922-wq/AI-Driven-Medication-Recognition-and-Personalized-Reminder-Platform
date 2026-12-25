from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Use DATABASE_URL for managed databases such as Neon.
    # Local development can continue using the individual DB_* values.
    DATABASE_URL: str | None = None
    DB_USER: str = "postgres"
    DB_PASSWORD: str | None = None
    DB_HOST: str = "localhost"
    DB_PORT: int = 5432
    DB_NAME: str = "pillsync_db"

    JWT_SECRET_KEY: str
    REMINDER_WORKER_SECRET: str | None = None
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    CORS_ORIGINS: str = "http://localhost:5173"
    FRONTEND_URL: str = "http://localhost:5173"

    FIREBASE_ENABLED: bool = False
    FIREBASE_SERVICE_ACCOUNT_PATH: str | None = None
    FIREBASE_SERVICE_ACCOUNT_JSON: str | None = None
    FIREBASE_PROJECT_ID: str | None = None

    GOOGLE_CLIENT_ID: str | None = None
    GOOGLE_CLIENT_SECRET: str | None = None
    GOOGLE_REDIRECT_URI: str | None = None
    GOOGLE_TOKEN_ENCRYPTION_KEY: str | None = None

    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-3.8-flash"

    OPENAI_API_KEY: str | None = None
    OPENAI_MODEL: str = "gpt-5.4-mini"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def database_url(self):
        from sqlalchemy import URL
        from sqlalchemy.engine import make_url

        if self.DATABASE_URL:
            url = make_url(self.DATABASE_URL.strip())

            if url.drivername in ("postgres", "postgresql"):
                url = url.set(drivername="postgresql+psycopg")

            if url.drivername != "postgresql+psycopg":
                raise ValueError(
                    "DATABASE_URL must use PostgreSQL with the psycopg driver."
                )

            return url

        if not self.DB_PASSWORD:
            raise ValueError(
                "Set DATABASE_URL or provide DB_PASSWORD for local PostgreSQL."
            )

        return URL.create(
            drivername="postgresql+psycopg",
            username=self.DB_USER,
            password=self.DB_PASSWORD,
            host=self.DB_HOST,
            port=self.DB_PORT,
            database=self.DB_NAME,
        )


settings = Settings()
