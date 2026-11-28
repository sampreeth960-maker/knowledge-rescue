"""Provision evaluation-only hackathon demo accounts (`demo_master` and `demo_apprentice`) cleanly.

Generates cryptographically unique PINs for both accounts, provisions them via the
authorized backend provisioning mechanism, stores ONLY PBKDF2-SHA256 PIN hashes in SQLite,
and writes the evaluation configuration to `backend/.env`.
"""

from pathlib import Path
import secrets
import sys

from fastapi.testclient import TestClient
from sqlalchemy import select

BACKEND_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_ROOT))

from app.core.auth import hash_pin  # noqa: E402
from app.core.config import clear_settings_cache, get_settings  # noqa: E402
from app.db.session import get_db_manager, reset_db_manager  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models.trade import TradeCategory  # noqa: E402
from app.models.worker import WorkerProfile  # noqa: E402
from app.schemas.worker import WorkerCreate  # noqa: E402
from app.services import worker_service  # noqa: E402


def _generate_unique_pin(prefix: str) -> str:
    alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"
    suffix = "".join(secrets.choice(alphabet) for _ in range(6))
    return f"KR-{prefix}-{suffix}"


def _upsert_env_vars(env_path: Path, updates: dict[str, str]) -> None:
    lines: list[str] = []
    if env_path.exists():
        lines = env_path.read_text(encoding="utf-8").splitlines()

    remaining = dict(updates)
    new_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        matched_key = None
        for key in remaining:
            if stripped.startswith(f"{key}="):
                matched_key = key
                break
        if matched_key is not None:
            new_lines.append(f"{matched_key}={remaining.pop(matched_key)}")
        else:
            new_lines.append(line)

    for key, val in remaining.items():
        new_lines.append(f"{key}={val}")

    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")


def main() -> None:
    clear_settings_cache()
    reset_db_manager()
    settings = get_settings()

    master_pin = _generate_unique_pin("MST")
    apprentice_pin = _generate_unique_pin("APR")
    while apprentice_pin == master_pin:
        apprentice_pin = _generate_unique_pin("APR")

    # Initialize schema & baseline reference data via FastAPI app
    app = create_app(settings)
    manager = get_db_manager(settings)

    with manager.create_session() as db:
        moto = db.scalar(
            select(TradeCategory).where(TradeCategory.slug == "motorcycle-mechanics")
        )
        if moto is None:
            raise RuntimeError("Motorcycle Mechanics trade category not seeded.")

        # 1. Ensure authorized Master account `demo_master` exists with freshly hashed unique PIN
        existing_master = db.scalar(
            select(WorkerProfile).where(WorkerProfile.username == "demo_master")
        )
        if existing_master is None:
            created_master = worker_service.create_worker(
                db,
                WorkerCreate(
                    full_name="Rajesh Sharma (Master Mechanic)",
                    role="master_mechanic",
                    trade_id=moto.id,
                    workshop_id=None,
                    preferred_language_code="en",
                    years_experience=18,
                    specialization="Two-wheeler diagnostics and overhaul (Evaluation Only)",
                    bio="Evaluation-only hackathon Master Mechanic account.",
                    is_demo=True,
                ),
            )
            created_master.username = "demo_master"
            created_master.pin_hash = hash_pin(master_pin)
        else:
            existing_master.role = "master_mechanic"
            existing_master.trade_id = moto.id
            existing_master.is_active = True
            existing_master.is_demo = True
            existing_master.pin_hash = hash_pin(master_pin)

        # Remove any legacy public electrician reviewer demo profile if present
        legacy_elec = db.scalar(
            select(WorkerProfile).where(
                WorkerProfile.username == "reviewer_elec", WorkerProfile.is_demo.is_(True)
            )
        )
        if legacy_elec is not None:
            legacy_elec.is_active = False

        # Deactivate/remove existing demo_apprentice so it gets freshly provisioned through /api/auth/provision
        existing_appr = db.scalar(
            select(WorkerProfile).where(WorkerProfile.username == "demo_apprentice")
        )
        if existing_appr is not None:
            existing_appr.pin_hash = hash_pin(apprentice_pin)
            existing_appr.role = "apprentice_mechanic"
            existing_appr.trade_id = moto.id
            existing_appr.is_active = True
            existing_appr.is_demo = True
        db.commit()

    # 2. Provision demo_apprentice through authorized `/api/auth/provision` endpoint if newly created
    with TestClient(app) as client:
        login_resp = client.post(
            "/api/auth/login",
            json={"username": "demo_master", "pin": master_pin},
        )
        assert login_resp.status_code == 200, f"Master login failed: {login_resp.text}"
        token = login_resp.json()["access_token"]
        client.headers["Authorization"] = f"Bearer {token}"

        with manager.create_session() as db:
            has_appr = db.scalar(
                select(WorkerProfile).where(WorkerProfile.username == "demo_apprentice")
            )
            moto = db.scalar(
                select(TradeCategory).where(TradeCategory.slug == "motorcycle-mechanics")
            )
            moto_id = moto.id if moto else 1

        if has_appr is None:
            prov_resp = client.post(
                "/api/auth/provision",
                json={
                    "full_name": "Arun Verma (Apprentice)",
                    "username": "demo_apprentice",
                    "pin": apprentice_pin,
                    "role": "apprentice_mechanic",
                    "trade_id": moto_id,
                    "preferred_language_code": "en",
                    "years_experience": 1,
                    "specialization": "Routine service & guided troubleshooting (Evaluation Only)",
                },
            )
            assert prov_resp.status_code == 201, f"Apprentice provisioning failed: {prov_resp.text}"
            # Label evaluation-only record cleanly in SQLite
            with manager.create_session() as db:
                appr = db.scalar(
                    select(WorkerProfile).where(WorkerProfile.username == "demo_apprentice")
                )
                if appr is not None:
                    appr.is_demo = True
                    appr.bio = "Evaluation-only hackathon Apprentice account."
                    db.commit()

    env_path = BACKEND_ROOT / ".env"
    _upsert_env_vars(
        env_path,
        {
            "KR_ENABLE_HACKATHON_DEMO": "true",
            "KR_HACKATHON_DEMO_MASTER_USERNAME": "demo_master",
            "KR_HACKATHON_DEMO_APPRENTICE_USERNAME": "demo_apprentice",
            "KR_HACKATHON_DEMO_MASTER_PIN": master_pin,
            "KR_HACKATHON_DEMO_APPRENTICE_PIN": apprentice_pin,
        },
    )
    print(f"Provisioned demo_master ({master_pin}) and demo_apprentice ({apprentice_pin}) with PBKDF2 hashes in SQLite.")


if __name__ == "__main__":
    main()
