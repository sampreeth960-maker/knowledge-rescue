"""Phase 6 tests for ReportLab A4 PDF generation, trade templates, approval/revision rules, Unicode rendering, and persistent storage."""

import hashlib
import unicodedata
from io import BytesIO
from pathlib import Path

import pypdfium2 as pdfium
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.core.errors import StorageError
from app.db.session import reset_db_manager
from app.main import create_app
from app.services.storage_service import StorageService
from tests.conftest import auth_login


def _extract_normalized_text(pdf_bytes: bytes) -> str:
    raw = "\n".join(p.extract_text() or "" for p in PdfReader(BytesIO(pdf_bytes)).pages)
    return " ".join(unicodedata.normalize("NFKC", raw).split())


def _moto_checklist() -> dict[str, bool]:
    return {
        "problem_accurate": True,
        "vehicle_info_correct": True,
        "observations_recorded": True,
        "causes_separated": True,
        "procedure_reviewed": True,
        "safety_present": True,
        "verification_documented": True,
    }


def _elec_checklist() -> dict[str, bool]:
    return {
        "equipment_circuit_reviewed": True,
        "observations_accurate": True,
        "causes_separated": True,
        "no_live_circuit_instructions": True,
        "safety_warnings_correct": True,
        "qualified_electrician_review": True,
        "verification_documented": True,
    }


def _create_verified_motorcycle_guide(client: TestClient) -> tuple[dict, dict]:
    moto = client.get("/api/trades/motorcycle-mechanics").json()
    workshop = client.post(
        "/api/workshops",
        json={"name": "Vijayawada Heritage Garage", "city": "Vijayawada", "state": "AP", "trade_id": moto["id"]},
    ).json()
    master = client.post(
        "/api/workers",
        json={
            "full_name": "Srinivas Rao",
            "role": "master_mechanic",
            "trade_id": moto["id"],
            "workshop_id": workshop["id"],
            "preferred_language_code": "en",
            "years_experience": 19,
        },
    ).json()
    session = client.post(
        "/api/interviews",
        json={
            "worker_id": master["id"],
            "trade_id": moto["id"],
            "language_code": "en",
            "topic": "Bajaj Pulsar 150 cold start hesitation",
            "equipment_or_vehicle": "Bajaj Pulsar 150 UG4",
            "initial_problem": "Engine hesitates and stalls for 2 minutes on morning start.",
        },
    ).json()
    for q_key, q_text, ans in [
        ("operating_conditions", "Under what conditions?", "Cold morning under choke off condition."),
        ("symptoms", "What symptoms?", "Stalls on slight throttle opening."),
        ("diagnostic_observations", "Physical checks?", "Intake manifold rubber boot cracked near clamp."),
        ("possible_causes", "Suspected causes?", "Maybe lean pilot jet or clogged fuel strainer."),
        ("confirmed_findings", "Confirmed findings?", "Cracked intake boot confirmed leaking air with carb spray."),
        ("tools_equipment", "Tools needed?", "8mm T-spanner, Phillips screwdriver"),
        ("repair_steps", "Repair steps?", "Replace cracked intake rubber boot; tighten clamp evenly."),
        ("safety_precautions", "Safety precautions?", "Keep open flames away from fuel line; cool engine first."),
        ("verification", "How to verify repair?", "Restart cold engine next morning; crisp idle at 1400 RPM."),
    ]:
        client.post(
            f"/api/interviews/{session['id']}/qa",
            json={"question_key": q_key, "question_text": q_text, "answer_text": ans},
        )
    guide = client.post(f"/api/interviews/{session['id']}/generate-guide").json()
    return guide, master


def _create_verified_electrical_guide(client: TestClient) -> tuple[dict, dict, dict]:
    elec = client.get("/api/trades/electrical-work").json()
    workshop = client.post(
        "/api/workshops",
        json={"name": "Secunderabad Safe Power Works", "city": "Secunderabad", "state": "Telangana", "trade_id": elec["id"]},
    ).json()
    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    author = client.post(
        "/api/workers",
        json={
            "full_name": "Venkatesh Murthy",
            "role": "experienced_electrician",
            "trade_id": elec["id"],
            "workshop_id": workshop["id"],
            "preferred_language_code": "en",
            "years_experience": 16,
        },
    ).json()
    reviewer = client.post(
        "/api/workers",
        json={
            "full_name": "K. Subrahmanyam",
            "role": "experienced_electrician",
            "trade_id": elec["id"],
            "workshop_id": workshop["id"],
            "preferred_language_code": "en",
            "years_experience": 25,
        },
    ).json()
    session = client.post(
        "/api/interviews",
        json={
            "worker_id": author["id"],
            "trade_id": elec["id"],
            "language_code": "en",
            "topic": "Water pump feeder RCCB nuisance trip",
            "equipment_or_vehicle": "Single-phase 30mA RCCB & 1HP Bore Pump Starter",
            "initial_problem": "RCCB trips immediately when starter contactor engages.",
        },
    ).json()
    for q_key, q_text, ans in [
        ("circuit_location", "Which circuit?", "Ground floor utility distribution board pump feeder"),
        ("operating_conditions", "Load conditions?", "Monsoon moisture in starter enclosure; 1HP motor load"),
        ("diagnostic_history", "Previous trips?", "Tripped twice yesterday after heavy rain"),
        ("diagnostic_observations", "Visual checks?", "Condensation marks visible inside starter cover"),
        ("possible_causes", "Suspected causes?", "Moisture tracking across starter coil terminal"),
        ("confirmed_findings", "Verified findings?", "Neutral-to-earth insulation resistance measured 0.1 MOhm when wet"),
        ("tools_equipment", "Test instruments?", "Lockout tagout kit, 500V insulation tester, insulated drivers"),
        ("repair_steps", "De-energized steps?", "Isolate main breaker, prove dead, dry & seal gland entry, replace corroded lug."),
        ("verification", "Verification?", "Insulation resistance > 50 MOhm before restoring supply; pump runs smoothly."),
    ]:
        client.post(
            f"/api/interviews/{session['id']}/qa",
            json={"question_key": q_key, "question_text": q_text, "answer_text": ans},
        )
    guide = client.post(f"/api/interviews/{session['id']}/generate-guide").json()
    return guide, author, reviewer


def test_motorcycle_pdf_template_sections_a4_and_checksum(client: TestClient) -> None:
    guide, master = _create_verified_motorcycle_guide(client)

    # Draft preview for master stamps NOT APPROVED
    draft_resp = client.post(
        f"/api/guides/{guide['id']}/pdfs",
        json={"document_mode": "original", "audience": "master"},
    )
    assert draft_resp.status_code == 201
    draft_pdf = draft_resp.json()
    assert draft_pdf["approval_status_at_generation"] == "draft"
    assert draft_pdf["document_type"] == "motorcycle_guide"
    draft_bytes = client.get(f"/api/pdfs/{draft_pdf['id']}/preview").content
    draft_text = "\n".join(p.extract_text() or "" for p in PdfReader(BytesIO(draft_bytes)).pages)
    assert "NOT APPROVED" in draft_text

    # Move through review and approve Revision 1
    assert (
        client.post(
            f"/api/guides/{guide['id']}/status",
            json={"target_status": "pending_review", "actor_worker_id": master["id"]},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/guides/{guide['id']}/status",
            json={
                "target_status": "approved",
                "actor_worker_id": master["id"],
                "checklist_confirmed": True,
                "checklist": _moto_checklist(),
            },
        ).status_code
        == 200
    )

    gen_resp = client.post(
        f"/api/guides/{guide['id']}/pdfs",
        json={"revision_number": 1, "document_mode": "original", "audience": "master"},
    )
    assert gen_resp.status_code == 201
    doc = gen_resp.json()
    assert doc["id"] != draft_pdf["id"]  # Draft stayed draft; approved generated fresh artifact or rev 1?
    # Note: rev 1 transitioned from draft to approved, wait—draft_pdf was also rev 1!
    # Wait: let's verify checksum, A4 geometry, and all required Motorcycle sections.
    dl_resp = client.get(f"/api/pdfs/{doc['id']}/download")
    assert dl_resp.status_code == 200
    assert dl_resp.headers["content-type"] == "application/pdf"
    pdf_bytes = dl_resp.content
    assert hashlib.sha256(pdf_bytes).hexdigest() == doc["sha256_checksum"]
    assert len(pdf_bytes) == doc["file_size_bytes"]

    reader = PdfReader(BytesIO(pdf_bytes))
    assert len(reader.pages) == doc["page_count"]
    page0 = reader.pages[0]
    # A4 portrait dimensions in points ~ 595.28 x 841.89
    assert 590 <= float(page0.mediabox.width) <= 600
    assert 835 <= float(page0.mediabox.height) <= 848

    full_text = _extract_normalized_text(pdf_bytes)
    for expected in [
        "KNOWLEDGE RESCUE",
        "Bajaj Pulsar 150 cold start hesitation",
        f"Guide #{guide['id']}",
        "Revision #1",
        "Srinivas Rao",
        "Vijayawada Heritage Garage",
        "Bajaj Pulsar 150 UG4",
        "Problem Description",
        "Operating Conditions",
        "Symptoms",
        "Diagnostic Observations",
        "Possible Causes (Unconfirmed Hypotheses)",
        "Confirmed Findings (Verified Diagnosis)",
        "Tools and Equipment",
        "Repair Procedure",
        "Safety Precautions",
        "Post-Repair Verification",
        "Original Interview Transcript (Preserved Verbatim)",
        "Engine hesitates and stalls",
        "Intake manifold rubber boot cracked",
    ]:
        assert expected in full_text, f"Missing Motorcycle PDF text: {expected}"


def test_electrician_pdf_template_mandatory_safety_and_reviewer(client: TestClient) -> None:
    guide, author, reviewer = _create_verified_electrical_guide(client)
    auth_login(client, "reviewer_elec", "KR-ELEC-2026")
    assert (
        client.post(
            f"/api/guides/{guide['id']}/status",
            json={"target_status": "pending_review", "actor_worker_id": author["id"]},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/guides/{guide['id']}/status",
            json={
                "target_status": "approved",
                "actor_worker_id": reviewer["id"],
                "checklist_confirmed": True,
                "qualified_electrical_review": True,
                "checklist": _elec_checklist(),
            },
        ).status_code
        == 200
    )

    doc = client.post(
        f"/api/guides/{guide['id']}/pdfs",
        json={"revision_number": 1, "document_mode": "original", "audience": "master"},
    ).json()
    assert doc["document_type"] == "electrical_guide"

    pdf_bytes = client.get(f"/api/pdfs/{doc['id']}/preview").content
    text = _extract_normalized_text(pdf_bytes)
    for expected in [
        "APPROVED FIELD KNOWLEDGE GUIDE",
        "MANDATORY ELECTRICAL SAFETY WARNINGS",
        "ELECTRICAL SAFETY POLICY",
        "Venkatesh Murthy",
        "Secunderabad Safe Power Works",
        "K. Subrahmanyam",
        "Electrical System",
        "Circuit / Equipment Location",
        "Observed Fault",
        "Operating Conditions and Load",
        "Diagnostic History",
        "Previous Observations",
        "Suspected Causes (Unconfirmed Hypotheses)",
        "Confirmed Findings (Verified Diagnosis)",
        "Tools and Equipment",
        "Work Performed (De-energized Procedure)",
        "Verification",
        "Original Interview Transcript (Preserved Verbatim)",
    ]:
        assert expected in text, f"Missing Electrician PDF text: {expected}"


def test_apprentice_access_control_and_revision_isolation(client: TestClient) -> None:
    guide, master = _create_verified_motorcycle_guide(client)
    gid = guide["id"]

    # Draft guide: apprentice cannot generate or list PDFs
    assert (
        client.post(
            f"/api/guides/{gid}/pdfs",
            json={"document_mode": "original", "audience": "apprentice"},
        ).status_code
        == 403
    )
    assert client.get(f"/api/apprentice/guides/{gid}/pdfs").status_code == 403

    # Master creates draft PDF
    draft_doc = client.post(
        f"/api/guides/{gid}/pdfs",
        json={"document_mode": "original", "audience": "master"},
    ).json()
    assert client.get(f"/api/apprentice/pdfs/{draft_doc['id']}/download").status_code == 403
    assert client.get(f"/api/pdfs/{draft_doc['id']}/preview?audience=apprentice").status_code == 403

    # Demo guide PDFs also blocked for apprentices
    demo_guides = [g for g in client.get("/api/guides").json() if g["is_demo"]]
    assert demo_guides, "Expected seeded demo guide"
    demo_gid = demo_guides[0]["id"]
    assert client.get(f"/api/apprentice/guides/{demo_gid}/pdfs").status_code == 403
    demo_doc = client.post(
        f"/api/guides/{demo_gid}/pdfs",
        json={"document_mode": "original", "audience": "master"},
    ).json()
    demo_text = "\n".join(
        p.extract_text() or ""
        for p in PdfReader(BytesIO(client.get(f"/api/pdfs/{demo_doc['id']}/preview").content)).pages
    )
    assert "DEMONSTRATION SAMPLE" in demo_text
    assert client.get(f"/api/apprentice/pdfs/{demo_doc['id']}/download").status_code == 403

    # Approve Revision 1 of real guide -> apprentice can generate & download Rev 1
    client.post(f"/api/guides/{gid}/status", json={"target_status": "pending_review", "actor_worker_id": master["id"]})
    client.post(
        f"/api/guides/{gid}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": master["id"],
            "checklist_confirmed": True,
            "checklist": _moto_checklist(),
        },
    )
    rev1_bilingual = client.post(
        f"/api/guides/{gid}/pdfs",
        json={"revision_number": 1, "document_mode": "bilingual", "audience": "apprentice"},
    )
    assert rev1_bilingual.status_code == 201
    rev1_doc = rev1_bilingual.json()
    assert rev1_doc["approval_status_at_generation"] == "approved"
    assert client.get(f"/api/apprentice/pdfs/{rev1_doc['id']}/download").status_code == 200

    # Reuse check: calling again for same rev/mode returns same persisted PdfDocument id
    reused = client.post(
        f"/api/guides/{gid}/pdfs",
        json={"revision_number": 1, "document_mode": "bilingual", "audience": "apprentice"},
    ).json()
    assert reused["id"] == rev1_doc["id"]

    # Edit guide -> creates pending/draft Revision 2; Rev 1 remains approved for apprentices
    patched = client.patch(
        f"/api/guides/{gid}",
        json={"summary": "Updated summary awaiting approval", "change_summary": "Clarify clamp torque", "edited_by_worker_id": master["id"]},
    )
    assert patched.status_code == 200
    assert patched.json()["current_revision_number"] == 2
    assert patched.json()["approved_revision_number"] == 1

    # Master previews Revision 2 -> stamped NOT APPROVED, apprentice still sees only Rev 1
    rev2_master = client.post(
        f"/api/guides/{gid}/pdfs",
        json={"revision_number": 2, "document_mode": "original", "audience": "master"},
    ).json()
    rev2_text = "\n".join(
        p.extract_text() or ""
        for p in PdfReader(BytesIO(client.get(f"/api/pdfs/{rev2_master['id']}/preview").content)).pages
    )
    assert "NOT APPROVED" in rev2_text
    assert client.get(f"/api/apprentice/pdfs/{rev2_master['id']}/download").status_code == 403
    apprentice_list = client.get(f"/api/apprentice/guides/{gid}/pdfs").json()
    assert all(item["revision_number"] == 1 for item in apprentice_list)

    # Approve Revision 2 -> both Revision 1 and Revision 2 PDFs remain intact and downloadable
    client.post(f"/api/guides/{gid}/status", json={"target_status": "pending_review", "actor_worker_id": master["id"]})
    client.post(
        f"/api/guides/{gid}/status",
        json={
            "target_status": "approved",
            "actor_worker_id": master["id"],
            "checklist_confirmed": True,
            "checklist": _moto_checklist(),
        },
    )
    rev2_approved = client.post(
        f"/api/guides/{gid}/pdfs",
        json={"revision_number": 2, "document_mode": "original", "audience": "apprentice"},
    ).json()
    assert rev2_approved["approval_status_at_generation"] == "approved"
    # Historical approved Rev 1 file & metadata stay intact for masters; apprentices get active approved Rev 2
    assert client.get(f"/api/pdfs/{rev1_doc['id']}/download").status_code == 200
    assert client.get(f"/api/apprentice/pdfs/{rev1_doc['id']}/download").status_code == 403
    assert client.get(f"/api/apprentice/pdfs/{rev2_approved['id']}/download").status_code == 200


def test_multipage_pdf_and_missing_fields_are_preserved(client: TestClient) -> None:
    moto = client.get("/api/trades/motorcycle-mechanics").json()
    workshop = client.post(
        "/api/workshops",
        json={"name": "Long Form Test Workshop", "city": "Pune", "state": "MH", "trade_id": moto["id"]},
    ).json()
    master = client.post(
        "/api/workers",
        json={"full_name": "Anil Deshmukh", "role": "master_mechanic", "trade_id": moto["id"], "workshop_id": workshop["id"]},
    ).json()
    steps = [
        {"step_number": i, "instruction": f"Detailed inspection step {i}: measure clearance and inspect fasteners carefully under service conditions.", "check_point": f"Step {i} spec OK"}
        for i in range(1, 28)
    ]
    guide = client.post(
        "/api/guides",
        json={
            "title": "Comprehensive Multi-Page Overhaul Check",
            "summary": "Long procedure spanning multiple A4 pages.",
            "equipment_details": "Hero Glamour 125",
            "problem_description": "Engine compression drop on hot climb.",
            "trade_id": moto["id"],
            "author_worker_id": master["id"],
            "language_code": "en",
            "origin_type": "verified_capture",
            "steps": steps,
            "missing_fields": ["verification", "safety_precautions"],
        },
    ).json()
    doc = client.post(
        f"/api/guides/{guide['id']}/pdfs",
        json={"document_mode": "original", "audience": "master"},
    ).json()
    assert doc["page_count"] >= 2
    pdf_bytes = client.get(f"/api/pdfs/{doc['id']}/preview").content
    reader = PdfReader(BytesIO(pdf_bytes))
    assert len(reader.pages) >= 2
    last_page_text = reader.pages[-1].extract_text() or ""
    assert f"Page {len(reader.pages)}" in last_page_text
    all_text = "\n".join(p.extract_text() or "" for p in reader.pages)
    assert "Not provided." in all_text
    assert "Missing Information" in all_text


def test_translation_honesty_and_six_script_unicode_rendering(client: TestClient) -> None:
    moto = client.get("/api/trades/motorcycle-mechanics").json()
    workshop = client.post(
        "/api/workshops",
        json={"name": "Multilingual Workshop", "city": "Hyderabad", "state": "TG", "trade_id": moto["id"]},
    ).json()

    samples = [
        ("en", "Clutch cable free play adjustment guide", "Clutch lever slips under load."),
        ("te", "హీరో స్ప్లెండర్ క్లచ్ సమస్య (Clutch Slip)", "బండి ఎక్కుడు ఎక్కేటప్పుడు క్లచ్ జారుతోంది (Clutch slips on steep incline)."),
        ("hi", "हीरो स्प्लेंडर क्लच प्लेट फिसलने की जांच", "चढ़ाई पर इंजन तेज़ घूमता है पर गति नहीं बढ़ती।"),
        ("ta", "ஹீரோ ஸ்ப்ளெண்டர் கிளட்ச் வழுக்கல் ஆய்வு", "மேட்டில் ஏறும் போது கிளட்ச் வழுக்குகிறது."),
        ("kn", "ಹೀರೋ ಸ್ಪ್ಲೆಂಡರ್ ಕ್ಲಚ್ ಜಾರುವಿಕೆ ತಪಾಸಣೆ", "ಏರು ರಸ್ತೆಯಲ್ಲಿ ಕ್ಲಚ್ ಜಾರುತ್ತಿದೆ."),
        ("ml", "ഹീറോ സ്പ്ലെൻഡർ ക്ലച്ച് സ്ലിപ്പ് പരിശോധന", "കയറ്റത്തിൽ ക്ലച്ച് തെന്നുന്നു."),
    ]

    for lang_code, title, problem in samples:
        worker = client.post(
            "/api/workers",
            json={
                "full_name": f"Master {lang_code.upper()}",
                "role": "master_mechanic",
                "trade_id": moto["id"],
                "workshop_id": workshop["id"],
                "preferred_language_code": lang_code,
            },
        ).json()
        guide = client.post(
            "/api/guides",
            json={
                "title": title,
                "summary": f"{lang_code} test guide",
                "equipment_details": "Hero Splendor 125",
                "problem_description": problem,
                "trade_id": moto["id"],
                "author_worker_id": worker["id"],
                "language_code": lang_code,
                "origin_type": "verified_capture",
            },
        ).json()
        doc = client.post(
            f"/api/guides/{guide['id']}/pdfs",
            json={"document_mode": "english" if lang_code != "en" else "original", "audience": "master"},
        ).json()
        pdf_bytes = client.get(f"/api/pdfs/{doc['id']}/download").content
        assert pdf_bytes.startswith(b"%PDF-")

        reader = PdfReader(BytesIO(pdf_bytes))
        extracted = "\n".join(p.extract_text() or "" for p in reader.pages)
        if lang_code != "en":
            assert "Reviewed English translation is unavailable" in extracted
            if lang_code == "te":
                assert "Clutch slips on steep incline" in _extract_normalized_text(pdf_bytes)
        else:
            assert title in extracted

        # Render page 1 with pypdfium2 and assert dark ink pixels exist in the content band
        pdf_doc = pdfium.PdfDocument(pdf_bytes)
        bitmap = pdf_doc[0].render(scale=1.5)
        pil_img = bitmap.to_pil().convert("L")
        width, height = pil_img.size
        # Title & problem region in upper-middle band
        crop = pil_img.crop((int(width * 0.08), int(height * 0.14), int(width * 0.92), int(height * 0.65)))
        dark_pixels = sum(1 for px in crop.tobytes() if px < 140)
        assert dark_pixels > 500, f"Expected rendered glyph ink pixels for {lang_code}, got {dark_pixels}"
        pdf_doc.close()


def test_storage_path_traversal_and_restart_persistence(make_test_settings) -> None:
    clear_settings = make_test_settings(db_name="persist_pdf.db")
    storage = StorageService(clear_settings)
    storage.ensure_directories()

    with pytest.raises(StorageError):
        storage.resolve_safe_pdf_path("../escape.pdf")
    with pytest.raises(StorageError):
        storage.resolve_safe_pdf_path("/absolute.pdf")
    with pytest.raises(StorageError):
        storage.resolve_safe_pdf_path("bad\x00name.pdf")

    reset_db_manager()
    app1 = create_app(clear_settings)
    with TestClient(app1) as c1:
        auth_login(c1, "master_moto", clear_settings.demo_master_pin)
        guide, _master = _create_verified_motorcycle_guide(c1)
        doc = c1.post(
            f"/api/guides/{guide['id']}/pdfs",
            json={"document_mode": "original", "audience": "master"},
        ).json()
        status = c1.get(f"/api/pdfs/{doc['id']}/status").json()
        assert status["file_present_on_disk"] is True
        original_bytes = c1.get(f"/api/pdfs/{doc['id']}/download").content
        doc_id = doc["id"]
        gid = guide["id"]

    # Simulated full backend restart against same SQLite DB + pdfs directory
    reset_db_manager()
    app2 = create_app(clear_settings)
    with TestClient(app2) as c2:
        auth_login(c2, "master_moto", clear_settings.demo_master_pin)
        listed = c2.get(f"/api/guides/{gid}/pdfs").json()
        assert len(listed) == 1
        assert listed[0]["id"] == doc_id
        reloaded_bytes = c2.get(f"/api/pdfs/{doc_id}/download").content
        assert reloaded_bytes == original_bytes
    reset_db_manager()


def test_docker_compose_mounts_persistent_pdfs_volume() -> None:
    compose_path = Path(__file__).resolve().parents[2] / "docker-compose.yml"
    text = compose_path.read_text(encoding="utf-8")
    assert "KR_PDFS_DIR: /srv/storage/pdfs" in text
    assert "kr_pdfs_data:/srv/storage/pdfs" in text
    assert "knowledge_rescue_pdfs_data" in text
    assert "knowledge_rescue_sqlite_data" in text
    assert "knowledge_rescue_documents_data" in text


def test_format_mixed_script_markup_keeps_indic_punctuation_and_splits_latin() -> None:
    from app.services.pdf.fonts import format_mixed_script_markup

    telugu_end = format_mixed_script_markup("ఇంజిన్ వేడెక్కుతోంది.")
    assert telugu_end == '<font name="NotoSansTelugu">ఇంజిన్ వేడెక్కుతోంది.</font>'

    kannada_end = format_mixed_script_markup("ಎಂಜಿನ್ ಬಿಸಿಯಾಗುತ್ತಿದೆ.")
    assert kannada_end == '<font name="NotoSansKannada">ಎಂಜಿನ್ ಬಿಸಿಯಾಗುತ್ತಿದೆ.</font>'

    mixed = format_mixed_script_markup("క్లచ్ (Clutch slips on steep incline) జారుతోంది.")
    assert '<font name="NotoSans"> (Clutch slips on steep incline) </font>' in mixed
    assert mixed.endswith('<font name="NotoSansTelugu">జారుతోంది.</font>')
