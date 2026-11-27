"""Tests for interview session creation, Q&A capture, and transcript generation."""

from fastapi.testclient import TestClient


def test_interview_session_creation_qa_and_completion(client: TestClient) -> None:
    moto_trade = client.get("/api/trades/motorcycle-mechanics").json()
    worker_resp = client.post(
        "/api/workers",
        json={
            "full_name": "Prakash Shinde",
            "role": "master_mechanic",
            "trade_id": moto_trade["id"],
            "preferred_language_code": "hi",
            "years_experience": 15,
            "is_demo": False,
        },
    )
    assert worker_resp.status_code == 201
    worker_id = worker_resp.json()["id"]

    session_resp = client.post(
        "/api/interviews",
        json={
            "worker_id": worker_id,
            "topic": "125cc motorcycle cold-start misfire diagnosis",
            "capture_mode": "voice_local",
            "is_demo": False,
        },
    )
    assert session_resp.status_code == 201
    session_data = session_resp.json()
    session_id = session_data["id"]
    assert session_data["status"] == "in_progress"
    assert len(session_data["suggested_prompts"]) >= 3
    assert session_data["transcript"]["engine_used"] == "deterministic_local"

    qa_resp = client.post(
        f"/api/interviews/{session_id}/qa",
        json={
            "question_key": "symptom",
            "question_text": "What symptom does the bike show in the morning?",
            "answer_text": "Engine cranks cleanly on kick-start but stalls after 5 seconds unless choke stays half open.",
            "duration_seconds": 18.5,
        },
    )
    assert qa_resp.status_code == 201
    qa_data = qa_resp.json()
    assert len(qa_data["qa_entries"]) == 1
    assert qa_data["qa_entries"][0]["sequence_no"] == 1
    assert "choke stays half open" in qa_data["transcript"]["normalized_text"]
    assert qa_data["transcript"]["word_count"] > 10

    complete_resp = client.post(f"/api/interviews/{session_id}/complete")
    assert complete_resp.status_code == 200
    completed = complete_resp.json()
    assert completed["status"] == "completed"
    assert completed["completed_at"] is not None

    fetch_resp = client.get(f"/api/interviews/{session_id}")
    assert fetch_resp.status_code == 200
    assert fetch_resp.json()["id"] == session_id
    assert len(fetch_resp.json()["qa_entries"]) == 1

    qa_id = fetch_resp.json()["qa_entries"][0]["id"]
    edit_qa_resp = client.patch(
        f"/api/interviews/{session_id}/qa/{qa_id}",
        json={"answer_text": "Engine cranks cleanly on kick-start but stalls unless choke stays half open for 60 seconds."},
    )
    assert edit_qa_resp.status_code == 200
    edited_entry = edit_qa_resp.json()["qa_entries"][0]
    assert "60 seconds" in edited_entry["answer_text"]
    assert "after 5 seconds" in edited_entry["original_answer_text"]

    guide_resp = client.post(f"/api/interviews/{session_id}/generate-guide")
    assert guide_resp.status_code == 201
    generated = guide_resp.json()
    assert generated["status"] == "draft"
    assert generated["source_session_id"] == session_id
    assert generated["origin_type"] == "verified_capture"
