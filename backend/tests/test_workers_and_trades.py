"""Tests for trade categories, workshops, worker profiles, and error handling."""

from fastapi.testclient import TestClient


def test_seeded_trades_include_motorcycle_pilot_and_electrical(client: TestClient) -> None:
    response = client.get("/api/trades")
    assert response.status_code == 200
    trades = response.json()
    slugs = {t["slug"]: t for t in trades}
    assert slugs["motorcycle-mechanics"]["pilot_status"] == "active_pilot"
    assert slugs["electrical-work"]["pilot_status"] == "extensible_ready"


def test_create_trade_workshop_and_worker_profile(client: TestClient) -> None:
    trade_resp = client.post(
        "/api/trades",
        json={
            "slug": "solar-technician",
            "name": "Solar Inverter & Rooftop Tech",
            "description": "DC/AC inverter troubleshooting and panel maintenance.",
            "pilot_status": "planned",
            "is_active": True,
            "default_prompts": ["Check DC isolator voltage before opening inverter."],
        },
    )
    assert trade_resp.status_code == 201
    trade_id = trade_resp.json()["id"]

    workshop_resp = client.post(
        "/api/workshops",
        json={
            "name": "Nashik Skill Hub",
            "city": "Nashik",
            "state": "Maharashtra",
            "trade_id": trade_id,
            "is_demo": False,
        },
    )
    assert workshop_resp.status_code == 201
    workshop_id = workshop_resp.json()["id"]

    worker_resp = client.post(
        "/api/workers",
        json={
            "full_name": "Anil Deshmukh",
            "role": "master_worker",
            "trade_id": trade_id,
            "workshop_id": workshop_id,
            "preferred_language_code": "mr",
            "years_experience": 12,
            "specialization": "Off-grid battery banks",
            "is_demo": False,
        },
    )
    assert worker_resp.status_code == 201
    worker = worker_resp.json()
    assert worker["full_name"] == "Anil Deshmukh"
    assert worker["trade_id"] == trade_id
    assert worker["workshop_id"] == workshop_id


def test_invalid_worker_requests_return_structured_errors(client: TestClient) -> None:
    # Invalid role -> 422 structured validation error
    bad_role = client.post(
        "/api/workers",
        json={
            "full_name": "Test User",
            "role": "unknown_role",
            "trade_id": 1,
        },
    )
    assert bad_role.status_code == 422
    assert bad_role.json()["error"]["code"] == "request_validation_error"

    # Non-existent trade_id -> 404 structured not_found error
    missing_trade = client.post(
        "/api/workers",
        json={
            "full_name": "Test User",
            "role": "master_mechanic",
            "trade_id": 99999,
        },
    )
    assert missing_trade.status_code == 404
    assert missing_trade.json()["error"]["code"] == "not_found"

    # Non-existent worker lookup -> 404
    missing_worker = client.get("/api/workers/99999")
    assert missing_worker.status_code == 404
    assert missing_worker.json()["error"]["code"] == "not_found"
