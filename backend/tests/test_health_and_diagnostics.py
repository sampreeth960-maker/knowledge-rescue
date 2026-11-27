"""Tests for startup, health endpoint, diagnostics, and zero-API-key policy."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_health_endpoint_reports_healthy(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["database_status"] == "connected"
    assert payload["storage_status"] == "writable"
    assert payload["service"] == "Knowledge Rescue"


def test_diagnostics_reports_key_not_set_and_ignores_ambient_keys(
    monkeypatch, make_test_settings
) -> None:
    # Even when ambient third-party credentials exist in the process environment,
    # Knowledge Rescue must NOT silently activate any optional provider.
    monkeypatch.setenv("OPENAI_API_KEY", "sk-ambient-should-be-ignored")
    monkeypatch.setenv("GEMINI_API_KEY", "AIza-ambient-should-be-ignored")
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-ant-ambient-should-be-ignored")

    settings = make_test_settings()
    app = create_app(settings)
    with TestClient(app) as test_client:
        response = test_client.get("/api/diagnostics")

    assert response.status_code == 200
    data = response.json()
    assert data["database_connected"] is True
    assert data["sqlite_foreign_keys_enabled"] is True
    assert data["storage_writable"] is True
    assert data["deterministic_local_mode"] is True

    providers = data["optional_providers"]
    assert len(providers) == 3
    for provider in providers:
        assert provider["configured"] is False
        assert provider["active"] is False
        assert provider["status_message"] == "Key not set"
        assert provider["execution_mode"] == "deterministic_local"
