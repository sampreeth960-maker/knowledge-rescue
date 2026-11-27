"""Application settings loaded from explicit environment configuration."""

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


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

    seed_demo_data: bool = True

    # Optional external AI/speech/translation integrations.
    # Strictly opt-in and never required for startup or core workflows.
    enable_optional_ai: bool = False
    optional_speech_api_key: str = ""
    optional_llm_api_key: str = ""
    optional_translation_api_key: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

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
