"""Typed application settings loaded from environment variables."""

from urllib.parse import urlsplit

from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_JWT_SECRET = "change-me-in-production-min-32-bytes"
DEFAULT_DB_PASSWORD = "docmind"


class Settings(BaseSettings):
    """Application configuration."""

    app_name: str = "DocMind API"
    environment: str = "development"
    enable_docs: bool = False
    database_url: str = "postgresql+psycopg://docmind:docmind@localhost:5432/docmind"
    cors_origins: str = "http://localhost:4200"

    jwt_secret_key: str = DEFAULT_JWT_SECRET
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 15
    refresh_token_expire_days: int = 7

    max_upload_mb: int = 10
    max_pages: int = 300
    storage_dir: str = "./storage"

    embedding_model_name: str = "BAAI/bge-small-en-v1.5"
    embedding_dimension: int = 384
    embedding_cache_dir: str = "./models_cache"
    embedding_batch_size: int = 32

    llm_provider: str = "none"
    llm_model: str = "gemini-2.5-flash"
    llm_api_key: str = ""
    llm_timeout_seconds: int = 30
    llm_max_output_tokens: int = 800
    rag_top_k: int = 5
    rag_min_score: float = 0.45
    chat_rate_limit_per_minute: int = 20
    auth_rate_limit_per_minute: int = 10
    daily_question_limit_per_user: int = 30
    registration_invite_code: str = ""
    trust_proxy_headers: bool = False

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def max_upload_bytes(self) -> int:
        """Return maximum allowed upload size in bytes."""
        return self.max_upload_mb * 1024 * 1024

    @property
    def cors_origin_list(self) -> list[str]:
        """Return parsed list of allowed CORS origins."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        """Return True when running in production environment."""
        return self.environment.strip().lower() == "production"

    def validate_production_settings(self) -> None:
        """Validate critical security settings when ENVIRONMENT=production."""
        if not self.is_production:
            return

        if (
            self.jwt_secret_key == DEFAULT_JWT_SECRET
            or len(self.jwt_secret_key.encode("utf-8")) < 32
        ):
            raise ValueError(
                "Production startup blocked: JWT_SECRET_KEY must be changed from default "
                "and be at least 32 bytes long."
            )

        origins = self.cors_origin_list
        if not origins or any(
            origin == "*" or "localhost" in origin.lower() or "127.0.0.1" in origin
            for origin in origins
        ):
            raise ValueError(
                "Production startup blocked: CORS_ORIGINS must not be empty or contain '*' "
                "or localhost."
            )

        db_password = urlsplit(self.database_url).password
        if not db_password or db_password == DEFAULT_DB_PASSWORD:
            raise ValueError(
                "Production startup blocked: DATABASE_URL must not use the default "
                "'docmind' or empty password."
            )


settings = Settings()
