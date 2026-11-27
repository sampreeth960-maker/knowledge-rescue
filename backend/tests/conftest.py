"""Shared pytest fixtures using isolated temporary SQLite databases and storage."""

from pathlib import Path
from typing import Iterator

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, clear_settings_cache
from app.db.session import reset_db_manager
from app.main import create_app


@pytest.fixture()
def make_test_settings(tmp_path: Path):
    """Factory returning isolated Settings backed by temporary directories."""

    def _factory(
        *,
        db_name: str = "test_knowledge_rescue.db",
        seed_demo_data: bool = True,
        enable_optional_ai: bool = False,
    ) -> Settings:
        db_path = tmp_path / "db" / db_name
        docs_dir = tmp_path / "documents"
        return Settings(
            app_env="test",
            database_url=f"sqlite:///{db_path.as_posix()}",
            documents_dir=docs_dir,
            seed_demo_data=seed_demo_data,
            enable_optional_ai=enable_optional_ai,
        )

    return _factory


@pytest.fixture()
def client(make_test_settings) -> Iterator[TestClient]:
    """FastAPI TestClient with fresh database, seeded data, and clean teardown."""
    clear_settings_cache()
    reset_db_manager()
    settings = make_test_settings()
    app = create_app(settings)
    with TestClient(app) as test_client:
        yield test_client
    reset_db_manager()
    clear_settings_cache()
