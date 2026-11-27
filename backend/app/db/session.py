"""SQLAlchemy 2.x engine and session management with SQLite FK enforcement."""

from pathlib import Path
from typing import Generator

from fastapi import Depends
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings


def _ensure_sqlite_parent_dir(database_url: str) -> None:
    """Create parent directory for file-backed SQLite URLs if missing."""
    if not database_url.startswith("sqlite:///"):
        return
    raw_path = database_url.removeprefix("sqlite:///")
    if raw_path in ("", ":memory:") or raw_path.startswith("file::memory:"):
        return
    db_file = Path(raw_path)
    db_file.parent.mkdir(parents=True, exist_ok=True)


def create_app_engine(settings: Settings) -> Engine:
    """Create configured SQLAlchemy engine with SQLite foreign-key enforcement."""
    _ensure_sqlite_parent_dir(settings.database_url)
    is_sqlite = settings.database_url.startswith("sqlite")
    connect_args = {"check_same_thread": False} if is_sqlite else {}
    engine = create_engine(
        settings.database_url,
        connect_args=connect_args,
        future=True,
        pool_pre_ping=True,
    )

    if is_sqlite:

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragmas(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            if ":memory:" not in settings.database_url:
                cursor.execute("PRAGMA journal_mode=WAL")
            cursor.close()

    return engine


class DatabaseManager:
    """Manages engine and sessionmaker lifecycle for a given Settings instance."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self.engine = create_app_engine(settings)
        self.session_factory = sessionmaker(
            bind=self.engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            class_=Session,
        )

    def create_session(self) -> Session:
        """Return a new SQLAlchemy Session."""
        return self.session_factory()

    def dispose(self) -> None:
        """Dispose underlying connection pool."""
        self.engine.dispose()


_default_manager: DatabaseManager | None = None


def get_db_manager(settings: Settings | None = None) -> DatabaseManager:
    """Return active DatabaseManager, initializing it lazily if needed."""
    global _default_manager
    resolved_settings = settings or get_settings()
    if _default_manager is None or _default_manager.settings.database_url != resolved_settings.database_url:
        if _default_manager is not None:
            _default_manager.dispose()
        _default_manager = DatabaseManager(resolved_settings)
    return _default_manager


def reset_db_manager() -> None:
    """Dispose and reset the global DatabaseManager (for tests/lifespan)."""
    global _default_manager
    if _default_manager is not None:
        _default_manager.dispose()
        _default_manager = None


def get_db(settings: Settings = Depends(get_settings)) -> Generator[Session, None, None]:
    """FastAPI dependency yielding a transactional database session."""
    manager = get_db_manager(settings)
    session = manager.create_session()
    try:
        yield session
        session.commit()
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
