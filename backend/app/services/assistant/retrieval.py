"""Deterministic relevance retrieval strictly restricted to verified, approved guides."""

import json
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Set

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.interview import InterviewSession
from app.models.knowledge import GuideRevision, KnowledgeGuide
from app.models.worker import WorkerProfile

_STOPWORDS: Set[str] = {
    "the",
    "and",
    "for",
    "with",
    "from",
    "that",
    "this",
    "when",
    "does",
    "what",
    "which",
    "where",
    "why",
    "how",
    "can",
    "are",
    "was",
    "were",
    "have",
    "has",
    "into",
    "near",
    "under",
    "about",
    "should",
    "could",
    "would",
    "tell",
    "please",
    "need",
    "want",
    "there",
    "their",
    "after",
    "before",
    "while",
    "only",
    "been",
    "inside",
    "outside",
    "during",
    "through",
    "between",
    "around",
    "above",
    "below",
    "box",
    "unit",
    "part",
    "parts",
    "side",
    "area",
    "strong",
    "high",
    "low",
    "issue",
    "issues",
    "problem",
    "problems",
    "fault",
    "faults",
    "check",
    "guide",
    "work",
    "bike",
    "motorcycle",
    "electrical",
    "mechanic",
    "electrician",
    "symptom",
    "symptoms",
}

_SYNONYM_MAP: Dict[str, str] = {
    # Spelling & morphological normalizations (Motorcycle)
    "carburettor": "carburetor",
    "carburettors": "carburetor",
    "carburetors": "carburetor",
    "carb": "carburetor",
    "tyre": "tire",
    "tyres": "tire",
    "tires": "tire",
    "silencer": "exhaust",
    "muffler": "exhaust",
    "slips": "slip",
    "slipping": "slip",
    "slipped": "slip",
    "brakes": "brake",
    "braking": "brake",
    "spongy": "brake",
    "starts": "start",
    "starting": "start",
    "starter": "start",
    "crank": "start",
    "cranking": "start",
    "knocks": "knock",
    "knocking": "knock",
    "rattles": "rattle",
    "rattling": "rattle",
    "vibrates": "vibration",
    "vibrating": "vibration",
    "vibrations": "vibration",
    "overheats": "overheat",
    "overheating": "overheat",
    "heating": "overheat",
    "leaks": "leak",
    "leaking": "leak",
    "leakage": "leak",
    "dripping": "leak",
    "drips": "leak",
    "flickers": "flicker",
    "flickering": "flicker",
    "dimming": "dim",
    "dims": "dim",
    "discharge": "discharging",
    "discharges": "discharging",
    "discharged": "discharging",
    "drained": "discharging",
    "mileage": "mileage",
    "average": "mileage",
    "suspension": "suspension",
    "shocker": "suspension",
    "shockers": "suspension",
    "forks": "fork",
    "sprockets": "sprocket",
    "chains": "chain",
    "clutches": "clutch",
    "plates": "plate",
    "batteries": "battery",
    "headlamp": "headlight",
    "headlights": "headlight",
    "bulb": "light",
    "lights": "light",
    "lighting": "light",
    # Spelling & technical synonyms (Electrical Work)
    "elcb": "rccb",
    "rccbs": "rccb",
    "mcbs": "mcb",
    "breaker": "mcb",
    "breakers": "mcb",
    "trips": "trip",
    "tripping": "trip",
    "tripped": "trip",
    "outlets": "socket",
    "outlet": "socket",
    "sockets": "socket",
    "plugs": "plug",
    "earthing": "earth",
    "grounding": "earth",
    "wires": "wiring",
    "wire": "wiring",
    "conductor": "wiring",
    "conductors": "wiring",
    "cable": "wiring",
    "cables": "wiring",
    "fans": "fan",
    "regulator": "fan",
    "capacitors": "capacitor",
    "condenser": "capacitor",
    "motors": "motor",
    "pump": "pump",
    "pumps": "pump",
    "inverters": "inverter",
    "ups": "inverter",
    "fuses": "fuse",
    "blown": "fuse",
    "fluctuations": "fluctuation",
    "fluctuating": "fluctuation",
    "fluctuate": "fluctuation",
    "sparks": "spark",
    "sparking": "spark",
    "arcing": "spark",
    "burns": "burning",
    "burnt": "burning",
    "burn": "burning",
    "smell": "smell",
    "odour": "smell",
    "odor": "smell",
    "shocks": "shock",
    "shocking": "shock",
    # Spelling & technical synonyms (Carpentry)
    "woods": "wood",
    "wooden": "wood",
    "timber": "wood",
    "ply": "plywood",
    "hinges": "hinge",
    "hinged": "hinge",
    "mortice": "mortise",
    "joinery": "joint",
    "joints": "joint",
    "warped": "warp",
    "warping": "warp",
    "swollen": "swell",
    "swelling": "swell",
    "shutters": "shutter",
    "doors": "door",
    "cabinets": "cabinet",
    "sanding": "sand",
    "sandpaper": "sand",
    "varnish": "polish",
    "termites": "termite",
    "borers": "termite",
    "blades": "blade",
    "routers": "router",
    "planers": "planer",
    "chisels": "chisel",
    # Spelling & technical synonyms (Plumbing)
    "pipes": "pipe",
    "piping": "pipe",
    "valves": "valve",
    "cocks": "valve",
    "tap": "valve",
    "taps": "valve",
    "faucet": "valve",
    "blocked": "blockage",
    "clog": "blockage",
    "clogged": "blockage",
    "choked": "blockage",
    "drains": "drain",
    "drainage": "drain",
    "traps": "trap",
    "ptrap": "trap",
    "seeping": "seepage",
    "seep": "seepage",
    "washers": "washer",
    "gaskets": "washer",
    "sealant": "solvent",
    "threads": "thread",
    "manholes": "manhole",
    # Spelling & technical synonyms (Welding & Fabrication)
    "welds": "weld",
    "welding": "weld",
    "welded": "weld",
    "welder": "weld",
    "porosity": "porosity",
    "pinholes": "porosity",
    "pinhole": "porosity",
    "slag": "slag",
    "deslagging": "slag",
    "electrodes": "electrode",
    "rods": "electrode",
    "fillers": "filler",
    "bevel": "bevel",
    "beveling": "bevel",
    "fillets": "fillet",
    "gussets": "gusset",
    "brackets": "bracket",
    "grinding": "grind",
    "grinder": "grind",
    "cracks": "crack",
    "cracked": "crack",
    "cracking": "crack",
    "spatter": "spatter",
    "undercut": "undercut",
    "galvanised": "galvanized",
    "zinc": "galvanized",
}

# Curated technical vocabulary bridge from Indian scripts to canonical domain concepts.
# Never treated as machine translation; used only to assist grounded retrieval against
# verified workshop guides.
_CROSS_SCRIPT_CONCEPT_HINTS: Dict[str, tuple[str, ...]] = {
    # Telugu
    "క్లచ్": ("clutch",),
    "బ్రేక్": ("brake",),
    "బ్యాటరీ": ("battery",),
    "ఇంజిన్": ("engine",),
    "చైన్": ("chain",),
    "మైలేజ్": ("mileage",),
    "షాక్": ("shock",),
    "సాకెట్": ("socket",),
    "ఫ్యాన్": ("fan",),
    "మోటార్": ("motor",),
    "ఇన్వర్టర్": ("inverter",),
    "ఫ్యూజ్": ("fuse",),
    "వైరింగ్": ("wiring",),
    "ఓవర్": ("overheat",),
    "మంట": ("spark", "burning"),
    "కాలిపోయిన": ("burning",),
    "తలుపు": ("door",),
    "కలప": ("wood",),
    "పైపు": ("pipe",),
    "లీకేజీ": ("leak",),
    "వెల్డింగ్": ("weld",),
    # Hindi
    "क्लच": ("clutch",),
    "ब्रेक": ("brake",),
    "बैटरी": ("battery",),
    "इंजन": ("engine",),
    "चैन": ("chain",),
    "माइलेज": ("mileage",),
    "करंट": ("shock",),
    "झटका": ("shock",),
    "सॉकेट": ("socket",),
    "पंखा": ("fan",),
    "मोटर": ("motor",),
    "इन्वर्टर": ("inverter",),
    "फ्यूज": ("fuse",),
    "फ्यूज़": ("fuse",),
    "वायरिंग": ("wiring",),
    "चिंगारी": ("spark",),
    "जलने": ("burning",),
    "लकड़ी": ("wood",),
    "दरवाज़ा": ("door",),
    "पाइप": ("pipe",),
    "रिसाव": ("leak",),
    "वेल्डिंग": ("weld",),
    # Tamil
    "கிளட்ச்": ("clutch",),
    "பிரேக்": ("brake",),
    "பேட்டரி": ("battery",),
    "மின்சாரம்": ("shock",),
    "மின்விசிறி": ("fan",),
    # Kannada
    "ಕ್ಲಚ್": ("clutch",),
    "ಬ್ರೇಕ್": ("brake",),
    "ಬ್ಯಾಟರಿ": ("battery",),
    "ಫ್ಯಾನ್": ("fan",),
    # Malayalam
    "ക്ಲച്ച്": ("clutch",),
    "ബ്രേക്ക്": ("brake",),
    "ബാറ്ററി": ("battery",),
    "ഫാൻ": ("fan",),
}

_LATIN_WORD_RE = re.compile(r"[a-z0-9]{2,}")
_UNICODE_NON_LATIN_RE = re.compile(r"[\u0900-\u0DFF]{2,}")


def _parse_json_list(raw: str) -> List[str]:
    try:
        parsed = json.loads(raw or "[]")
        if isinstance(parsed, list):
            return [str(x) for x in parsed]
    except json.JSONDecodeError:
        pass
    return []


def _parse_json_steps(raw: str) -> List[dict]:
    try:
        parsed = json.loads(raw or "[]")
        if isinstance(parsed, list):
            return [x for x in parsed if isinstance(x, dict)]
    except json.JSONDecodeError:
        pass
    return []


def _parse_json_dict(raw: str) -> Dict[str, Any]:
    try:
        parsed = json.loads(raw or "{}")
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    return {}


def normalize_tokens(text: str) -> tuple[Set[str], Set[str], bool]:
    """Return ``(canonical_tokens, non_latin_tokens, used_cross_script_hints)``."""
    lowered = text.lower()
    raw_latin = _LATIN_WORD_RE.findall(lowered)
    canonical: Set[str] = set()
    for tok in raw_latin:
        if tok in _STOPWORDS:
            continue
        norm = _SYNONYM_MAP.get(tok, tok)
        if norm not in _STOPWORDS:
            canonical.add(norm)
            # Strip trailing plural 's' for simple stems >= 4 chars
            if len(norm) >= 4 and norm.endswith("s"):
                stem = norm[:-1]
                if stem not in _STOPWORDS:
                    canonical.add(_SYNONYM_MAP.get(stem, stem))

    non_latin: Set[str] = set(_UNICODE_NON_LATIN_RE.findall(text))
    used_hints = False
    for script_word, mapped_concepts in _CROSS_SCRIPT_CONCEPT_HINTS.items():
        if script_word in text:
            used_hints = True
            for concept in mapped_concepts:
                canonical.add(concept)

    return canonical, non_latin, used_hints


@dataclass
class RetrievedGuideHit:
    """Verified approved guide match with deterministic relevance score breakdown."""

    guide: KnowledgeGuide
    revision: GuideRevision
    score: float
    matched_terms: List[str]
    matched_sections: List[str]
    symptoms: List[str] = field(default_factory=list)
    possible_causes: List[str] = field(default_factory=list)
    diagnostic_observations: List[str] = field(default_factory=list)
    diagnostic_history: List[str] = field(default_factory=list)
    confirmed_findings: List[str] = field(default_factory=list)
    tools_required: List[str] = field(default_factory=list)
    safety_warnings: List[str] = field(default_factory=list)
    steps: List[dict] = field(default_factory=list)
    missing_fields: List[str] = field(default_factory=list)
    trade_metadata: Dict[str, Any] = field(default_factory=dict)
    used_cross_script_hints: bool = False


def retrieve_approved_guides(
    db: Session,
    *,
    query_text: str,
    trade_id: Optional[int] = None,
    max_results: int = 3,
    min_score: float = 3.0,
) -> List[RetrievedGuideHit]:
    """Deterministically retrieve and score ONLY approved non-demo verified guides."""
    query_canon, query_non_latin, used_hints = normalize_tokens(query_text)
    if not query_canon and not query_non_latin:
        return []

    stmt = (
        select(KnowledgeGuide)
        .where(
            KnowledgeGuide.is_demo.is_(False),
            KnowledgeGuide.origin_type == "verified_capture",
            KnowledgeGuide.status != "archived",
            KnowledgeGuide.approved_revision_number.is_not(None),
        )
        .options(
            selectinload(KnowledgeGuide.revisions),
            selectinload(KnowledgeGuide.trade),
            selectinload(KnowledgeGuide.author_worker).selectinload(WorkerProfile.workshop),
            selectinload(KnowledgeGuide.source_session).selectinload(InterviewSession.transcript),
        )
    )
    if trade_id is not None:
        stmt = stmt.where(KnowledgeGuide.trade_id == trade_id)

    candidates = list(db.scalars(stmt).all())
    hits: List[RetrievedGuideHit] = []

    for guide in candidates:
        rev = next(
            (
                r
                for r in guide.revisions
                if r.revision_number == guide.approved_revision_number
                and r.approval_status_at_revision == "approved"
            ),
            None,
        )
        if rev is None:
            continue

        symptoms = _parse_json_list(rev.symptoms_json)
        possible_causes = _parse_json_list(rev.possible_causes_json)
        observations = _parse_json_list(rev.diagnostic_observations_json)
        history = _parse_json_list(rev.diagnostic_history_json)
        confirmed = _parse_json_list(rev.confirmed_findings_json)
        tools = _parse_json_list(rev.tools_required_json)
        safety = _parse_json_list(rev.safety_warnings_json)
        steps = _parse_json_steps(rev.steps_json)
        missing_fields = _parse_json_list(rev.missing_fields_json)
        trade_metadata = _parse_json_dict(getattr(rev, "trade_metadata_json", "{}"))
        trade_meta_text = " ".join(str(v) for v in trade_metadata.values())

        transcript_text = ""
        if guide.source_session and guide.source_session.transcript:
            transcript_text = guide.source_session.transcript.normalized_text or ""

        field_buckets: Sequence[tuple[str, str, float]] = (
            (
                "title_equipment",
                f"{rev.title} {rev.summary} {rev.equipment_details} {rev.circuit_or_location} {trade_meta_text}",
                3.0,
            ),
            (
                "problem_symptoms",
                f"{rev.problem_description} {' '.join(symptoms)}",
                2.5,
            ),
            (
                "findings_steps",
                " ".join(
                    confirmed
                    + observations
                    + history
                    + [f"{s.get('instruction', '')} {s.get('check_point', '')}" for s in steps]
                ),
                2.0,
            ),
            (
                "causes_tools_conditions",
                " ".join(possible_causes + tools + [rev.conditions, rev.verification_notes]),
                1.5,
            ),
            ("verified_transcript", transcript_text, 1.0),
        )

        total_score = 0.0
        matched_terms: Set[str] = set()
        matched_sections: List[str] = []
        high_signal_hits = 0

        for bucket_name, bucket_text, weight in field_buckets:
            if not bucket_text.strip():
                continue
            b_canon, b_non_latin, _ = normalize_tokens(bucket_text)
            overlap_canon = query_canon & b_canon
            # Also allow partial prefix overlap for Indic script words >= 3 chars
            overlap_indic = {
                qt
                for qt in query_non_latin
                if any(qt in bt or bt in qt for bt in b_non_latin if len(bt) >= 3)
            }
            bucket_matches = overlap_canon | overlap_indic
            if bucket_matches:
                matched_sections.append(bucket_name)
                matched_terms.update(bucket_matches)
                total_score += weight * len(bucket_matches)
                if weight >= 2.0:
                    high_signal_hits += len(bucket_matches)

        # Require genuine substantive match (avoid generic weak matches)
        if total_score >= min_score and (high_signal_hits >= 1 or len(matched_terms) >= 2):
            hits.append(
                RetrievedGuideHit(
                    guide=guide,
                    revision=rev,
                    score=round(total_score, 2),
                    matched_terms=sorted(matched_terms),
                    matched_sections=matched_sections,
                    symptoms=symptoms,
                    possible_causes=possible_causes,
                    diagnostic_observations=observations,
                    diagnostic_history=history,
                    confirmed_findings=confirmed,
                    tools_required=tools,
                    safety_warnings=safety,
                    steps=steps,
                    missing_fields=missing_fields,
                    trade_metadata=trade_metadata,
                    used_cross_script_hints=used_hints,
                )
            )

    hits.sort(key=lambda h: (-h.score, -len(h.matched_terms), -h.guide.id))
    return hits[:max_results]
