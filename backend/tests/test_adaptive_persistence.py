"""Tests for adaptive interview persistence, pause/resume, migrations, and multilingual templates."""

import sqlite3

from fastapi.testclient import TestClient

from app.db.init_db import init_database
from app.db.session import DatabaseManager, reset_db_manager
from app.main import create_app
from tests.conftest import auth_login


def _setup_worker_and_trades(client: TestClient) -> tuple[int, int, int]:
    trades = client.get("/api/trades").json()
    moto_id = next(t["id"] for t in trades if t["slug"] == "motorcycle-mechanics")
    elec_id = next(t["id"] for t in trades if t["slug"] == "electrical-work")
    worker = client.post(
        "/api/workers",
        json={
            "full_name": "Srinivas Rao",
            "role": "master_mechanic",
            "trade_id": moto_id,
            "preferred_language_code": "te",
            "years_experience": 19,
            "is_demo": False,
        },
    ).json()
    return worker["id"], moto_id, elec_id


def test_adaptive_ambiguity_hypothesis_separation_and_duplicate_prevention(
    client: TestClient,
) -> None:
    worker_id, moto_id, _ = _setup_worker_and_trades(client)

    session = client.post(
        "/api/interviews",
        json={
            "worker_id": worker_id,
            "trade_id": moto_id,
            "language_code": "en",
            "topic": "Rear wheel rattle on Hero Splendor 125",
            "equipment_or_vehicle": "Hero Splendor 125",
            "initial_problem": "Rattling noise from rear wheel during acceleration above 35 km/h.",
        },
    ).json()

    state0 = session["adaptive_state"]
    assert "vehicle_make_model" in state0["known_facts"]
    assert "problem_location" in state0["known_facts"]
    assert "conditions_and_speed" in state0["known_facts"]
    # Next question must skip already-known vehicle/location/speed fields
    next_key = state0["next_question"]["question_key"]
    assert next_key not in {"vehicle_make_model", "problem_location", "conditions_and_speed"}

    # Submit an ambiguous 1-word answer -> must trigger clarification
    s1 = client.post(
        f"/api/interviews/{session['id']}/qa",
        json={
            "question_key": next_key,
            "question_text": state0["next_question"]["question_text"],
            "answer_text": "noise",
        },
    ).json()
    assert len(s1["adaptive_state"]["unclear_facts"]) == 1
    assert s1["adaptive_state"]["next_question"]["question_key"] == f"clarify_{next_key}"

    # Submit a speculative cause for confirmed_findings -> must stay in possible_causes, not confirmed_findings
    s2 = client.post(
        f"/api/interviews/{session['id']}/qa",
        json={
            "question_key": "confirmed_findings",
            "question_text": "What was confirmed?",
            "answer_text": "Maybe loose chain sprocket bolts or worn damper rubber.",
        },
    ).json()
    assert "confirmed_findings" not in s2["adaptive_state"]["known_facts"]
    assert "possible_causes" in s2["adaptive_state"]["known_facts"]


def test_pause_resume_and_persistence_across_restart_without_duplicate_questions(
    make_test_settings,
) -> None:
    settings = make_test_settings(db_name="adaptive_restart.db", seed_demo_data=True)
    reset_db_manager()
    app1 = create_app(settings)

    with TestClient(app1) as c1:
        auth_login(c1, "master_moto", settings.demo_master_pin)
        worker_id, moto_id, _ = _setup_worker_and_trades(c1)
        created = c1.post(
            "/api/interviews",
            json={
                "worker_id": worker_id,
                "trade_id": moto_id,
                "language_code": "te",
                "topic": "Clutch slip on Hero Splendor",
                "equipment_or_vehicle": "Hero Splendor 100cc",
                "initial_problem": "Clutch slips at 50 km/h.",
            },
        ).json()
        sid = created["id"]
        q1 = created["adaptive_state"]["next_question"]
        assert "తెలుగు" in q1["question_text"] or "మీరు" in q1["question_text"] or "బండి" in q1["question_text"]

        answered = c1.post(
            f"/api/interviews/{sid}/qa",
            json={
                "question_key": q1["question_key"],
                "question_text": q1["question_text"],
                "answer_text": "Lever free play was 0 mm and engine oil smelled burnt.",
            },
        ).json()
        qa_id = answered["qa_entries"][0]["id"]

        # Correct the answer and check revision persistence
        corrected = c1.patch(
            f"/api/interviews/{sid}/qa/{qa_id}",
            json={"answer_text": "Lever free play was 0 mm and clutch plates were glazed."},
        ).json()
        assert len(corrected["adaptive_state"]["correction_history"]) >= 1
        assert "0 mm" in corrected["qa_entries"][0]["original_answer_text"]

        paused = c1.post(f"/api/interviews/{sid}/pause").json()
        assert paused["status"] == "paused"
        assert paused["paused_at"] is not None

    # Simulate full server restart against same SQLite DB
    reset_db_manager()
    app2 = create_app(settings)
    with TestClient(app2) as c2:
        auth_login(c2, "master_moto", settings.demo_master_pin)
        resumed = c2.post(f"/api/interviews/{sid}/resume").json()
        assert resumed["status"] == "in_progress"
        assert q1["question_key"] in resumed["adaptive_state"]["questions_asked"]
        # Must NOT ask q1 again after restart
        if resumed["adaptive_state"]["next_question"] is not None:
            assert resumed["adaptive_state"]["next_question"]["question_key"] != q1["question_key"]
        assert len(resumed["adaptive_state"]["correction_history"]) >= 1


def test_sqlite_backward_compatible_migration_adds_adaptive_columns(make_test_settings) -> None:
    settings = make_test_settings(db_name="legacy_migration.db", seed_demo_data=False)
    db_path = settings.database_url.removeprefix("sqlite:///")
    from pathlib import Path

    Path(db_path).parent.mkdir(parents=True, exist_ok=True)
    # Create legacy Phase 1 interview_sessions without adaptive_state_json or paused_at
    conn = sqlite3.connect(db_path)
    conn.execute(
        """
        CREATE TABLE interview_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            worker_id INTEGER NOT NULL,
            trade_id INTEGER NOT NULL,
            language_code VARCHAR(16) NOT NULL,
            topic VARCHAR(200) NOT NULL,
            status VARCHAR(32) NOT NULL DEFAULT 'in_progress',
            capture_mode VARCHAR(32) NOT NULL DEFAULT 'voice_local',
            is_demo BOOLEAN NOT NULL DEFAULT 0,
            started_at DATETIME NOT NULL,
            completed_at DATETIME,
            created_at DATETIME NOT NULL,
            updated_at DATETIME NOT NULL
        )
        """
    )
    conn.commit()
    conn.close()

    manager = DatabaseManager(settings)
    try:
        init_database(manager, settings)
        conn2 = sqlite3.connect(db_path)
        cols = {row[1] for row in conn2.execute("PRAGMA table_info(interview_sessions)").fetchall()}
        conn2.close()
        assert "adaptive_state_json" in cols
        assert "paused_at" in cols
        assert "equipment_or_vehicle" in cols
    finally:
        manager.dispose()
