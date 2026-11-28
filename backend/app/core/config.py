"""Application settings loaded from explicit environment configuration."""

from functools import lru_cache
import logging
from pathlib import Path
import secrets
from typing import List

from pydantic import AliasChoices, Field, model_validator
from pydantic_settings import (
    BaseSettings,
    PydanticBaseSettingsSource,
    SettingsConfigDict,
)

_EPHEMERAL_DEV_SECRET = secrets.token_hex(32)
_logger = logging.getLogger(__name__)
_WARNED_EPHEMERAL_PROD = False


class Settings(BaseSettings):
    """Configuration for Knowledge Rescue backend.

    All environment overrides use the ``KR_`` prefix so ambient third-party
    provider keys (such as OPENAI_API_KEY or GEMINI_API_KEY) are never
    silently read or activated.
    """

    model_config = SettingsConfigDict(
        env_prefix="KR_",
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        """Exclude local dev .env overrides when app_env is explicitly set to 'test' or 'production'."""
        init_data = getattr(init_settings, "init_kwargs", {}) or {}
        explicit_env = str(init_data.get("app_env", "")).lower()
        if explicit_env in ("test", "production"):
            return (init_settings, env_settings, file_secret_settings)
        return (init_settings, env_settings, dotenv_settings, file_secret_settings)

    app_name: str = "Knowledge Rescue"
    app_version: str = "0.1.0-phase1"
    app_env: str = "development"
    debug: bool = False
    host: str = "0.0.0.0"
    port: int = 8000
    api_prefix: str = "/api"

    cors_origins: str = (
        "http://localhost:5173,http://localhost:8080,"
        "http://127.0.0.1:5173,http://127.0.0.1:8080"
    )

    database_url: str = "sqlite:///./data/db/knowledge_rescue.db"
    documents_dir: Path = Path("./data/documents")
    pdfs_dir: Path | None = None
    max_upload_bytes: int = Field(default=5 * 1024 * 1024, ge=1024)
    allowed_upload_extensions: tuple[str, ...] = (
        ".wav",
        ".mp3",
        ".ogg",
        ".m4a",
        ".webm",
        ".pdf",
        ".txt",
    )

    seed_demo_data: bool = False

    # Prototype Hackathon Authentication & RBAC settings.
    # Leave KR_AUTH_SECRET_KEY empty locally for an ephemeral per-process key;
    # set a strong 32+ char secret in deployed environments. Weak non-empty keys
    # (< 32 chars) are rejected cleanly at startup.
    auth_secret_key: str = ""
    require_persistent_auth_secret: bool = False
    auth_token_ttl_seconds: int = Field(default=8 * 3600, ge=300, le=7 * 24 * 3600)
    auth_max_failed_logins: int = Field(default=5, ge=2, le=50)
    auth_rate_window_seconds: int = Field(default=60, ge=10, le=3600)
    demo_master_pin: str = "KR-MOTO-2026"
    demo_reviewer_pin: str = "KR-ELEC-2026"
    demo_apprentice_pin: str = "KR-APPR-2026"
    enable_hackathon_demo: bool = False
    hackathon_demo_master_username: str = "demo_master"
    hackathon_demo_apprentice_username: str = "demo_apprentice"
    hackathon_demo_master_pin: str = ""
    hackathon_demo_apprentice_pin: str = ""
    round2_demo_access: bool = Field(
        default=False,
        validation_alias=AliasChoices(
            "KR_ROUND2_DEMO_ACCESS",
            "ROUND2_DEMO_ACCESS",
            "round2_demo_access",
        ),
    )

    @model_validator(mode="after")
    def _validate_auth_secret(self) -> "Settings":
        global _WARNED_EPHEMERAL_PROD
        if (
            self.app_env.lower() == "test"
            and "enable_hackathon_demo" not in self.model_fields_set
        ):
            self.enable_hackathon_demo = False
            self.hackathon_demo_master_pin = ""
            self.hackathon_demo_apprentice_pin = ""
        if (
            self.app_env.lower() == "test"
            and "round2_demo_access" not in self.model_fields_set
        ):
            self.round2_demo_access = False
        if self.app_env.lower() == "production" and self.round2_demo_access:
            raise ValueError(
                "ROUND2_DEMO_ACCESS cannot be enabled when KR_APP_ENV=production."
            )
        trimmed = self.auth_secret_key.strip()
        if trimmed and len(trimmed) < 32:
            raise ValueError(
                "KR_AUTH_SECRET_KEY must be at least 32 characters long when explicitly set."
            )
        if not trimmed and self.app_env.lower() == "production":
            if self.require_persistent_auth_secret:
                raise ValueError(
                    "KR_AUTH_SECRET_KEY is required when KR_REQUIRE_PERSISTENT_AUTH_SECRET=true in production."
                )
            if not _WARNED_EPHEMERAL_PROD:
                _logger.warning(
                    "KR_AUTH_SECRET_KEY is unset in production; using ephemeral process signing key (sessions reset on restart)."
                )
                _WARNED_EPHEMERAL_PROD = True
        return self

    # Optional external AI/speech/translation integrations.
    # Strictly opt-in and never required for startup or core workflows.
    enable_optional_ai: bool = False
    optional_speech_api_key: str = ""
    optional_llm_api_key: str = ""
    optional_translation_api_key: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins into a strict explicit allowlist."""
        return [
            origin.strip()
            for origin in self.cors_origins.split(",")
            if origin.strip() and origin.strip() != "*"
        ]

    @property
    def resolved_auth_secret(self) -> str:
        """Return configured signing secret or ephemeral process key (never empty)."""
        return self.auth_secret_key.strip() or _EPHEMERAL_DEV_SECRET

    @property
    def resolved_documents_dir(self) -> Path:
        """Return absolute normalized path for persistent generated/uploaded documents."""
        return self.documents_dir.resolve()

    @property
    def resolved_pdfs_dir(self) -> Path:
        """Return absolute normalized path for persistent generated PDFs."""
        if self.pdfs_dir is not None:
            return self.pdfs_dir.resolve()
        return (self.documents_dir / "pdfs").resolve()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()


def clear_settings_cache() -> None:
    """Clear settings cache (useful in automated tests with modified env vars)."""
    get_settings.cache_clear()
