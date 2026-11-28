"""Tests for SQLite initialization, foreign key enforcement, and persistence."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError

from app.db.init_db import init_database
from app.db.session import DatabaseManager, reset_db_manager
from app.main import create_app
from app.models.worker import WorkerProfile
from tests.conftest import auth_login


def test_database_initialization_creates_expected_tables(make_test_settings) -> None:
    settings = make_test_settings(db_name="schema_check.db")
    manager = DatabaseManager(settings)
    try:
        init_database(manager, settings)
        inspector = inspect(manager.engine)
        table_names = set(inspector.get_table_names())
        expected = {
            "trade_categories",
            "languages",
            "workshops",
            "worker_profiles",
            "interview_sessions",
            "interview_qa",
            "transcripts",
            "knowledge_guides",
            "guide_revisions",
            "guide_approval_logs",
            "pdf_documents",
            "apprentice_queries",
        }
        assert expected.issubset(table_names)
    finally:
        manager.dispose()


def test_sqlite_foreign_keys_enforced(make_test_settings) -> None:
    settings = make_test_settings(db_name="fk_check.db")
    manager = DatabaseManager(settings)
    try:
        init_database(manager, settings)
        session = manager.create_session()
        try:
            fk_status = session.execute(text("PRAGMA foreign_keys")).scalar()
            assert fk_status == 1

            bad_worker = WorkerProfile(
                full_name="Orphan Worker",
                role="master_mechanic",
                trade_id=99999,
                preferred_language_code="hi",
            )
            session.add(bad_worker)
            with pytest.raises(IntegrityError):
                session.flush()
            session.rollback()
        finally:
            session.close()
    finally:
        manager.dispose()


def test_database_persists_records_across_app_restarts(make_test_settings) -> None:
    settings = make_test_settings(db_name="persist_restart.db", seed_demo_data=True)

    reset_db_manager()
    app_one = create_app(settings)
    with TestClient(app_one) as client_one:
        auth_login(client_one, "master_moto", settings.demo_master_pin)
        trades = client_one.get("/api/trades").json()
        moto_id = next(t["id"] for t in trades if t["slug"] == "motorcycle-mechanics")

        create_resp = client_one.post(
            "/api/workers",
            json={
                "full_name": "Vikram Pawar",
                "role": "master_mechanic",
                "trade_id": moto_id,
                "preferred_language_code": "mr",
                "years_experience": 18,
                "specialization": "Gearbox & clutch overhaul",
                "is_demo": False,
            },
        )
        assert create_resp.status_code == 201
        created_id = create_resp.json()["id"]

    # Simulate fresh process/app restart pointing at the same SQLite file.
    reset_db_manager()
    app_two = create_app(settings)
    with TestClient(app_two) as client_two:
        auth_login(client_two, "master_moto", settings.demo_master_pin)
        get_resp = client_two.get(f"/api/workers/{created_id}")
        assert get_resp.status_code == 200
        assert get_resp.json()["full_name"] == "Vikram Pawar"
        assert get_resp.json()["years_experience"] == 18
