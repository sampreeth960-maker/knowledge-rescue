"""Deterministic rule-based adaptive interview engine for skilled trades.

This module uses domain rules, keyword/pattern extraction, contradiction
checks, ambiguity detection, and trade-specific knowledge models without
calling any external LLM or paid AI APIs.
"""

import re
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple


@dataclass(frozen=True)
class KnowledgeFieldSpec:
    """Definition of a single capture field in a trade knowledge model."""

    key: str
    label: str
    required: bool
    question_en: str
    question_te: Optional[str] = None
    question_hi: Optional[str] = None
    clarification_en: str = ""


MOTORCYCLE_FIELDS: Tuple[KnowledgeFieldSpec, ...] = (
    KnowledgeFieldSpec(
        key="vehicle_make_model",
        label="Vehicle Make & Model",
        required=True,
        question_en="Which motorcycle make, model, or engine cc has this issue?",
        question_te="ఈ సమస్య ఏ బైక్ మోడల్ లేదా ఎన్ని cc బండిలో వస్తోంది?",
        question_hi="यह समस्या किस बाइक मॉडल या कितने cc की मोटरसाइकिल में आ रही है?",
        clarification_en="Please mention the motorcycle brand/model or engine cc (for example, Splendor 100cc or Pulsar 150).",
    ),
    KnowledgeFieldSpec(
        key="problem_description",
        label="Problem Description",
        required=True,
        question_en="What main problem did the customer report when bringing the bike in?",
        question_te="కస్టమర్ బండి తెచ్చినప్పుడు చెప్పిన ప్రధాన సమస్య ఏమిటి?",
        question_hi="ग्राहक ने बाइक लाते समय मुख्य समस्या क्या बताई?",
        clarification_en="Please describe the core fault in one clear sentence.",
    ),
    KnowledgeFieldSpec(
        key="symptoms",
        label="Observed Symptoms",
        required=True,
        question_en="What exact sound, vibration, smoke, or riding symptom do you observe?",
        question_te="మీరు గమనించిన ఖచ్చితమైన శబ్దం, వైబ్రేషన్ లేదా లక్షణం ఏమిటి?",
        question_hi="आपको कौन सा सटीक शोर, कंपन, धुआं या लक्षण दिख रहा है?",
        clarification_en="Please specify the observable symptom (such as knocking, rattling, misfire, slip, or fluid leak).",
    ),
    KnowledgeFieldSpec(
        key="conditions_and_speed",
        label="Conditions & Speed",
        required=True,
        question_en="At what speed, gear, engine temperature, or riding load does the problem occur?",
        question_te="ఏ వేగం, గేర్, ఇంజిన్ వేడి లేదా లోడ్ వద్ద ఈ సమస్య వస్తుంది?",
        question_hi="यह समस्या किस स्पीड, गियर, इंजन तापमान या लोड पर आती है?",
        clarification_en="Please state the riding speed (km/h or low/high speed), gear, or whether it happens cold or hot.",
    ),
    KnowledgeFieldSpec(
        key="problem_location",
        label="Problem Location",
        required=True,
        question_en="Which part or area of the motorcycle is the fault coming from (rear wheel, clutch cover, carburettor, front fork, etc.)?",
        question_te="బండిలో ఏ భాగం నుండి (వెనుక చక్రం, క్లచ్, కార్బ్యురేటర్, ఇంజిన్) ఈ సమస్య వస్తోంది?",
        question_hi="मोटरसाइकिल के किस हिस्से से (पिछला पहिया, क्लच, कार्बोरेटर, इंजन) समस्या आ रही है?",
        clarification_en="Please pinpoint the physical area on the bike where the symptom is noticed.",
    ),
    KnowledgeFieldSpec(
        key="diagnostic_observations",
        label="Diagnostic Observations",
        required=True,
        question_en="What physical checks or measurements have you already observed on the bike?",
        question_te="మీరు ఇప్పటివరకు బండిపై చేసిన తనిఖీలు లేదా కొలతల్లో ఏమి కనిపించింది?",
        question_hi="आपने अब तक बाइक की जांच में क्या देखा या नापा है?",
        clarification_en="Describe concrete workshop checks (play, oil level, plug colour, voltage, brake lining).",
    ),
    KnowledgeFieldSpec(
        key="possible_causes",
        label="Possible Causes (Suspected)",
        required=False,
        question_en="What possible causes do you suspect before opening or confirming?",
        question_te="విడిభాగాలు విప్పే ముందు మీరు అనుమానిస్తున్న కారణాలు ఏమిటి?",
        question_hi="पार्ट्स खोलने से पहले आपको कौन से संभावित कारण लगते हैं?",
        clarification_en="List suspected causes separately from confirmed faults.",
    ),
    KnowledgeFieldSpec(
        key="confirmed_findings",
        label="Confirmed Findings",
        required=False,
        question_en="Which exact worn, loose, or damaged part was confirmed after inspection?",
        question_te="తనిఖీ తర్వాత ఖచ్చితంగా నిర్ధారించిన లోపం లేదా పాడైన పార్ట్ ఏమిటి?",
        question_hi="जांच के बाद कौन सा खराब या ढीला पार्ट पक्का कन्फर्म हुआ?",
        clarification_en="State only what was physically confirmed, or choose 'I don't know' if not yet opened.",
    ),
    KnowledgeFieldSpec(
        key="tools_and_equipment",
        label="Tools & Equipment",
        required=True,
        question_en="Which spanners, gauges, multimeter, or special tools are required for this job?",
        question_te="ఈ రిపేర్‌కు ఏ స్పానర్లు, గేజ్‌లు లేదా టూల్స్ అవసరం?",
        question_hi="इस मरम्मत के लिए कौन से पाना, गेज या विशेष टूल चाहिए?",
        clarification_en="Name the specific tools or spare parts kept ready.",
    ),
    KnowledgeFieldSpec(
        key="repair_steps",
        label="Repair Steps",
        required=True,
        question_en="Walk through the exact step-by-step repair or adjustment procedure.",
        question_te="రిపేర్ లేదా అడ్జస్ట్‌మెంట్ చేసే దశలవారీ విధానాన్ని చెప్పండి.",
        question_hi="मरम्मत या एडजस्टमेंट की चरण-दर-चरण प्रक्रिया बताएं।",
        clarification_en="Describe the actual repair actions in sequence.",
    ),
    KnowledgeFieldSpec(
        key="safety_precautions",
        label="Safety Precautions",
        required=True,
        question_en="What safety precautions (center stand, fuel shutoff, hot exhaust, battery disconnect) must an apprentice follow?",
        question_te="అప్రెంటిస్ పాటించాల్సిన భద్రతా జాగ్రత్తలు (సెంటర్ స్టాండ్, వేడి ఎగ్జాస్ట్, ఇంధనం) ఏమిటి?",
        question_hi="अप्रेंटिस को कौन सी सुरक्षा सावधानियां (सेंटर स्टैंड, गर्म एग्जॉस्ट, फ्यूल बंद) रखनी चाहिए?",
        clarification_en="Mention at least one workshop safety precaution for apprentices.",
    ),
    KnowledgeFieldSpec(
        key="post_repair_verification",
        label="Verification After Repair",
        required=True,
        question_en="How do you test and verify that the motorcycle is safe and fixed before delivery?",
        question_te="రిపేర్ పూర్తయిన తర్వాత బండి సరిగా ఉందని ఎలా పరీక్షిస్తారు?",
        question_hi="मरम्मत के बाद डिलीवरी से पहले बाइक ठीक हुई है या नहीं, यह कैसे जांचते हैं?",
        clarification_en="State the road test, idle check, or measurement confirming the fix.",
    ),
)


ELECTRICIAN_FIELDS: Tuple[KnowledgeFieldSpec, ...] = (
    KnowledgeFieldSpec(
        key="electrical_system",
        label="Electrical System or Equipment",
        required=True,
        question_en="Which electrical system, panel, appliance, or motor is affected?",
        question_te="ఏ ఎలక్ట్రికల్ సిస్టమ్, బోర్డు, సాకెట్ లేదా మోటార్‌లో సమస్య ఉంది?",
        question_hi="कौन सा इलेक्ट्रिकल सिस्टम, पैनल, सॉकेट या मोटर प्रभावित है?",
        clarification_en="Specify the equipment (such as 30mA RCCB, MCB, ceiling fan, water pump motor, inverter, or wall socket).",
    ),
    KnowledgeFieldSpec(
        key="circuit_location",
        label="Circuit or Equipment Location",
        required=True,
        question_en="Where is this circuit or equipment located (kitchen, bathroom geyser line, main DB, pump room, etc.)?",
        question_te="ఈ సర్క్యూట్ లేదా పరికరం ఎక్కడ ఉంది (వంటగది, మెయిన్ బోర్డ్, బాత్రూమ్ లైన్)?",
        question_hi="यह सर्किट या उपकरण किस जगह पर है (रसोई, मेन DB, बाथरूम लाइन, पंप रूम)?",
        clarification_en="Specify the room, distribution board circuit, or area.",
    ),
    KnowledgeFieldSpec(
        key="observed_fault",
        label="Observed Fault",
        required=True,
        question_en="What exact electrical fault was reported or observed first?",
        question_te="మొదట గమనించిన ఖచ్చితమైన ఎలక్ట్రికల్ లోపం ఏమిటి?",
        question_hi="सबसे पहले कौन सी इलेक्ट्रिकल खराबी देखी या बताई गई?",
        clarification_en="Describe the fault clearly without guessing the root cause.",
    ),
    KnowledgeFieldSpec(
        key="operating_conditions_load",
        label="Operating Conditions & Load",
        required=True,
        question_en="Under what operating conditions or appliance load does this fault happen?",
        question_te="ఏ లోడ్ లేదా పరిస్థితుల్లో (ఉదా: హీటర్ ఆన్ చేసినప్పుడు) ఈ లోపం వస్తుంది?",
        question_hi="यह खराबी किस लोड या स्थिति (जैसे हीटर चालू करने पर) में होती है?",
        clarification_en="Explain which switch, appliance, weather/moisture condition, or load triggers it.",
    ),
    KnowledgeFieldSpec(
        key="symptoms",
        label="Observed Symptoms",
        required=True,
        question_en="What symptoms are visible (tripping, flickering, slow speed, humming, sparks, burning smell, or shock)?",
        question_te="కనిపిస్తున్న లక్షణాలు ఏమిటి (ట్రిప్ అవ్వడం, స్లోగా తిరగడం, స్పార్క్స్, వాసన)?",
        question_hi="क्या लक्षण दिख रहे हैं (ट्रिप होना, धीमा चलना, चिंगारी, जलने की गंध)?",
        clarification_en="Describe what can be seen, heard, or smelled from a safe distance.",
    ),
    KnowledgeFieldSpec(
        key="safety_precautions",
        label="Safety Precautions & Safe Isolation",
        required=True,
        question_en="What isolation steps and PPE keep people away from danger before any competent electrician inspects the circuit?",
        question_te="తనిఖీకి ముందు మెయిన్ స్విచ్ ఆఫ్ చేయడం మరియు ఇతరులను దూరంగా ఉంచే భద్రతా చర్యలు ఏమిటి?",
        question_hi="किसी योग्य इलेक्ट्रीशियन द्वारा जांच से पहले सप्लाई बंद करने और लोगों को दूर रखने की सुरक्षा सावधानियां क्या हैं?",
        clarification_en="Specify safe supply isolation by a competent person, lockout, and keeping apprentices away from live parts.",
    ),
    KnowledgeFieldSpec(
        key="previous_observations",
        label="Previous Observations",
        required=True,
        question_en="What prior checks or visual observations were noted safely without touching energized conductors?",
        question_te="లైవ్ వైర్లు తాకకుండా బయటి నుండి గమనించిన విషయాలు ఏమిటి?",
        question_hi="लाइव तारों को छुए बिना सुरक्षित रूप से पहले क्या देखा गया?",
        clarification_en="Describe visual checks or dead-circuit observations only.",
    ),
    KnowledgeFieldSpec(
        key="diagnostic_history",
        label="Diagnostic History",
        required=False,
        question_en="Were any breakers reset, fuses replaced, or dead-circuit insulation tests done earlier?",
        question_te="ఇంతకు ముందు ఫ్యూజ్ మార్చడం లేదా బ్రేకర్ రీసెట్ చేయడం లాంటివి జరిగాయా?",
        question_hi="क्या पहले कोई फ्यूज़ बदला गया, MCB रीसेट की गई या डेड-सर्किट टेस्ट किया गया?",
        clarification_en="Share earlier repair or test attempts.",
    ),
    KnowledgeFieldSpec(
        key="suspected_causes",
        label="Suspected Causes (Hypotheses)",
        required=False,
        question_en="What causes do you suspect (pending de-energized verification)?",
        question_te="పరీక్షించాల్సిన అనుమానిత కారణాలు ఏమిటి?",
        question_hi="बिना सप्लाई जांच के आधार पर कौन से संभावित कारण हो सकते हैं?",
        clarification_en="Keep unverified hypotheses separate from confirmed findings.",
    ),
    KnowledgeFieldSpec(
        key="confirmed_findings",
        label="Confirmed Findings",
        required=False,
        question_en="Once safely isolated and proved dead by a qualified electrician, what fault was confirmed?",
        question_te="పూర్తిగా పవర్ ఆఫ్ చేసి నిర్ధారించిన తర్వాత ఖచ్చితమైన లోపం ఏమిటి?",
        question_hi="योग्य इलेक्ट्रीशियन द्वारा पूरी तरह सप्लाई बंद और डेड साबित करने के बाद क्या खराबी पक्की मिली?",
        clarification_en="State only dead-circuit confirmed findings, or choose 'I don't know'.",
    ),
    KnowledgeFieldSpec(
        key="tools_and_equipment",
        label="Insulated Tools & Instruments",
        required=True,
        question_en="Which insulated tools, voltage tester, or dead-circuit meter does a qualified electrician need?",
        question_te="ఈ పనికి ఏ ఇన్సులేటెడ్ టూల్స్, వోల్టేజ్ టెస్టర్ లేదా మీటర్ అవసరం?",
        question_hi="इस काम के लिए कौन से इंसुलेटेड टूल, वोल्टेज टेस्टर या मीटर जरूरी हैं?",
        clarification_en="List insulated tools and test instruments.",
    ),
    KnowledgeFieldSpec(
        key="work_performed",
        label="Work Performed (De-energized Procedure)",
        required=True,
        question_en="Outline the safe de-energized repair steps performed by a qualified electrician.",
        question_te="పవర్ ఆఫ్ చేసిన తర్వాత అర్హత గల ఎలక్ట్రీషియన్ చేసే సురక్షిత మరమ్మతు దశలు ఏమిటి?",
        question_hi="सप्लाई बंद होने के बाद योग्य इलेक्ट्रीशियन द्वारा किए जाने वाले सुरक्षित मरम्मत चरण बताएं।",
        clarification_en="Describe the de-energized work sequence clearly.",
    ),
    KnowledgeFieldSpec(
        key="verification",
        label="Verification After Isolation Removal",
        required=True,
        question_en="How does a qualified electrician verify insulation, earthing, and safe operation after repair?",
        question_te="రిపేర్ తర్వాత ఎర్తింగ్ మరియు సురక్షిత పనితీరును ఎలా నిర్ధారిస్తారు?",
        question_hi="मरम्मत के बाद योग्य इलेक्ट्रीशियन अर्थिंग और सुरक्षित संचालन की पुष्टि कैसे करते हैं?",
        clarification_en="Specify dead-circuit resistance/continuity checks and final supervised test.",
    ),
)


_UNKNOWN_MARKERS = (
    "i don't know",
    "i dont know",
    "don't know",
    "dont know",
    "not sure",
    "no idea",
    "cannot say",
    "unknown",
    "did not observe",
    "didn't check",
    "not checked",
    "pata nahi",
    "malum nahi",
    "nahi pata",
    "తెలియదు",
    "தெரியாது",
    "ಗೊತ್ತಿಲ್ಲ",
    "അറിയില്ല",
)

_AMBIGUOUS_SINGLE_WORDS = {
    "yes",
    "no",
    "ok",
    "okay",
    "maybe",
    "problem",
    "issue",
    "fault",
    "noise",
    "sound",
    "sometimes",
    "something",
    "check",
    "broken",
    "bad",
    "slow",
    "trips",
    "tripping",
    "leak",
    "heat",
}

_HYPOTHESIS_MARKERS = (
    "maybe",
    "might be",
    "could be",
    "probably",
    "suspect",
    "suspected",
    "possibly",
    "perhaps",
    "looks like",
    "seems like",
    "guess",
    "lagta hai",
    "ho sakta hai",
    "కావచ్చు",
)

_CONFIRMED_MARKERS = (
    "confirmed",
    "measured",
    "tested",
    "found",
    "inspected and saw",
    "probed dead",
    "insulation failed",
    "plates were glazed",
    "shoe lining worn",
    "bearing worn",
    "capacitor dead",
    "loose terminal",
    "melted wire",
    "blown",
    "cracked",
)

_BIKE_MAKE_MODEL_RE = re.compile(
    r"\b(?:hero\s+splendor|splendor(?:\s+plus)?|hf\s+deluxe|passion\s+pro|"
    r"bajaj\s+pulsar|pulsar\s*\d*|platina|ct\s*100|discover|"
    r"honda\s+shine|cb\s*shine|unicorn|activa(?:\s*\d*g)?|"
    r"tvs\s+apache|apache\s*\d*|jupiter|xl\s*100|raider|"
    r"yamaha\s+fz|fz-?s|r15|royal\s+enfield|classic\s*350|bullet|"
    r"suzuki\s+access|\d{2,3}\s*cc(?:\s+(?:bike|motorcycle|scooter|commuter))?)\b",
    re.IGNORECASE,
)

_BIKE_LOCATIONS = (
    "rear wheel",
    "front wheel",
    "clutch",
    "clutch cover",
    "gearbox",
    "carburettor",
    "carburetor",
    "rear brake",
    "front brake",
    "drum brake",
    "disc brake",
    "headlight",
    "battery",
    "alternator",
    "stator",
    "front fork",
    "suspension",
    "shock absorber",
    "chain",
    "sprocket",
    "exhaust",
    "cylinder head",
    "spark plug",
    "fuel tank",
    "petcock",
)

_BIKE_SYMPTOMS = (
    "rattling",
    "knocking",
    "fails to start",
    "won't start",
    "hard start",
    "discharges",
    "battery drain",
    "responds poorly",
    "poor braking",
    "spongy",
    "clutch slips",
    "slipping",
    "low mileage",
    "poor mileage",
    "overheating",
    "fuel leakage",
    "fuel leak",
    "flickers",
    "flickering",
    "suspension noise",
    "clunking",
    "shutdown",
    "stalls",
    "stalling",
    "misfire",
    "vibration",
    "smoke",
)

_ELEC_SYSTEMS = (
    "mcb",
    "rccb",
    "elcb",
    "distribution board",
    "main db",
    "db box",
    "socket",
    "wall outlet",
    "plug point",
    "ceiling fan",
    "fan",
    "water pump",
    "pump motor",
    "submersible",
    "water heater",
    "geyser",
    "inverter",
    "fuse",
    "wiring",
    "cable",
    "conductor",
    "lighting circuit",
)

_ELEC_LOCATIONS = (
    "kitchen",
    "bathroom",
    "bedroom",
    "living room",
    "hall",
    "one room",
    "pump room",
    "distribution board",
    "main board",
    "meter board",
    "terrace",
    "garage",
    "workshop",
    "corridor",
    "wall box",
)

_ELEC_SYMPTOMS = (
    "trips",
    "tripping",
    "sparks",
    "sparking",
    "runs slowly",
    "slow speed",
    "loses power",
    "no power",
    "hums",
    "humming",
    "does not start",
    "lasts only a few minutes",
    "backup low",
    "fuse failures",
    "fuse blows",
    "voltage fluctuations",
    "fluctuation",
    "burning smell",
    "burn smell",
    "exposed",
    "damaged",
    "electric shock",
    "shock",
    "overheating",
    "arcing",
    "smoke",
    "flickering",
)

_ELECTRICAL_CRITICAL_HAZARDS = (
    "electric shock",
    "shock",
    "sparks",
    "sparking",
    "arcing",
    "burning smell",
    "burn smell",
    "burnt",
    "smoke",
    "overheating",
    "exposed conductor",
    "exposed wire",
    "exposed wiring",
    "damaged electrical wiring",
    "damaged wiring",
    "bare wire",
    "live wire",
)

_SPEED_RE = re.compile(r"\b(\d{1,3})\s*(?:km/h|kmph|kph)\b", re.IGNORECASE)


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _is_unknown_text(text: str) -> bool:
    lower = text.lower().strip()
    return any(marker in lower for marker in _UNKNOWN_MARKERS)


def _is_ambiguous_answer(text: str, field_key: str) -> Tuple[bool, str]:
    cleaned = _normalize(text)
    lower = cleaned.lower()
    words = [w for w in re.split(r"\s+", lower) if w]

    if not cleaned:
        return True, "No detail was provided."

    if len(words) == 1 and lower.strip(".,!?") in _AMBIGUOUS_SINGLE_WORDS:
        return True, f"Single-word response '{cleaned}' is ambiguous for {field_key}."

    # Short vague answer lacking numbers or concrete nouns
    if len(words) <= 2 and not re.search(r"\d", cleaned) and not any(
        tok in lower for tok in ("splendor", "pulsar", "activa", "mcb", "rccb", "fuse", "fan", "pump", "inverter")
    ):
        # Allow short concise non-Latin answers (e.g., Telugu/Hindi) if >= 4 chars and not generic
        if any(ord(ch) > 127 for ch in cleaned) and len(cleaned) >= 4:
            return False, ""
        return True, f"Response '{cleaned}' is too brief to extract reliable technical detail."

    if any(phrase in lower for phrase in ("not very sure maybe", "something like that", "either this or that")):
        return True, "Response expresses uncertainty without concrete details."

    return False, ""


def _add_fact(
    known: Dict[str, Any],
    confidence: Dict[str, float],
    key: str,
    value: Any,
    conf: float,
) -> None:
    if not value:
        return
    if isinstance(value, list):
        existing = list(known.get(key, []))
        for item in value:
            if item and item not in existing:
                existing.append(item)
        if existing:
            known[key] = existing
            confidence[key] = max(confidence.get(key, 0.0), conf)
    else:
        val_str = str(value).strip()
        if not val_str:
            return
        known[key] = val_str
        confidence[key] = max(confidence.get(key, 0.0), conf)


def _extract_speed_descriptors(text: str) -> List[str]:
    lower = text.lower()
    descriptors: List[str] = []
    for match in _SPEED_RE.finditer(text):
        val = int(match.group(1))
        descriptors.append(f"{val} km/h")
    if "low speed" in lower or "slow speed" in lower or "idle" in lower:
        descriptors.append("low_speed")
    if "high speed" in lower or "high rpm" in lower or "top gear" in lower:
        descriptors.append("high_speed")
    return descriptors


def _detect_vehicle_models(text: str) -> List[str]:
    return [m.group(0).strip() for m in _BIKE_MAKE_MODEL_RE.finditer(text)]


def _extract_from_statement(
    trade_slug: str,
    text: str,
    known: Dict[str, Any],
    confidence: Dict[str, float],
    *,
    is_initial: bool = False,
    target_field: str = "",
) -> None:
    cleaned = _normalize(text)
    if not cleaned:
        return
    lower = cleaned.lower()
    is_hypothesis = any(marker in lower for marker in _HYPOTHESIS_MARKERS)

    if trade_slug == "electrical-work":
        if is_initial and "observed_fault" not in known:
            _add_fact(known, confidence, "observed_fault", cleaned, 0.88)

        matched_systems = [s for s in _ELEC_SYSTEMS if s in lower]
        if matched_systems and "electrical_system" not in known:
            _add_fact(known, confidence, "electrical_system", ", ".join(matched_systems), 0.85)

        matched_locs = [loc for loc in _ELEC_LOCATIONS if loc in lower]
        if matched_locs:
            existing_loc = str(known.get("circuit_location") or "").strip()
            parts = [p.strip() for p in existing_loc.split(",") if p.strip()]
            for loc in matched_locs:
                if loc not in parts:
                    parts.append(loc)
            _add_fact(known, confidence, "circuit_location", ", ".join(parts), 0.85)

        matched_symptoms = [sym for sym in _ELEC_SYMPTOMS if sym in lower]
        if matched_symptoms:
            _add_fact(known, confidence, "symptoms", matched_symptoms, 0.9)

        cond_patterns = (
            "when ",
            "during ",
            "switched on",
            "plugged in",
            "inserted",
            "overload",
            "heavy load",
            "monsoon",
            "rain",
            "damp",
            "intermittent",
            "repeated",
        )
        if any(p in lower for p in cond_patterns):
            _add_fact(known, confidence, "operating_conditions_load", cleaned, 0.8)

        if is_hypothesis:
            _add_fact(known, confidence, "suspected_causes", [cleaned], 0.6)
        elif (
            target_field not in ("diagnostic_observations", "previous_observations", "possible_causes", "suspected_causes")
            and any(m in lower for m in _CONFIRMED_MARKERS)
        ):
            _add_fact(known, confidence, "confirmed_findings", [cleaned], 0.85)
    else:
        if is_initial and "problem_description" not in known:
            _add_fact(known, confidence, "problem_description", cleaned, 0.88)

        models = _detect_vehicle_models(cleaned)
        if models and "vehicle_make_model" not in known:
            _add_fact(known, confidence, "vehicle_make_model", models[0], 0.9)

        matched_locs = [loc for loc in _BIKE_LOCATIONS if loc in lower]
        if matched_locs:
            existing_loc = str(known.get("problem_location") or "").strip()
            parts = [p.strip() for p in existing_loc.split(",") if p.strip()]
            for loc in matched_locs:
                if loc not in parts:
                    parts.append(loc)
            _add_fact(known, confidence, "problem_location", ", ".join(parts), 0.88)

        matched_symptoms = [sym for sym in _BIKE_SYMPTOMS if sym in lower]
        if matched_symptoms:
            _add_fact(known, confidence, "symptoms", matched_symptoms, 0.9)

        cond_patterns = (
            "during ",
            "at ",
            "when ",
            "morning",
            "cold start",
            "warm",
            "hot",
            "uphill",
            "speed breaker",
            "bump",
            "km/h",
            "kmph",
            "rpm",
            "acceleration",
            "high speed",
            "low speed",
            "sometimes",
            "repeatedly",
        )
        if any(p in lower for p in cond_patterns):
            _add_fact(known, confidence, "conditions_and_speed", cleaned, 0.82)

        if is_hypothesis:
            _add_fact(known, confidence, "possible_causes", [cleaned], 0.6)
        elif (
            target_field not in ("diagnostic_observations", "previous_observations", "possible_causes", "suspected_causes")
            and any(m in lower for m in _CONFIRMED_MARKERS)
        ):
            _add_fact(known, confidence, "confirmed_findings", [cleaned], 0.85)


def _select_question_text(spec: KnowledgeFieldSpec, language_code: str) -> str:
    if language_code == "te" and spec.question_te:
        return f"{spec.question_te} ({spec.question_en})"
    if language_code == "hi" and spec.question_hi:
        return f"{spec.question_hi} ({spec.question_en})"
    return spec.question_en


def _evaluate_electrical_safety(
    trade_slug: str, texts: List[str]
) -> Dict[str, Any]:
    combined = " ".join(texts).lower()
    hazards = [h for h in _ELECTRICAL_CRITICAL_HAZARDS if h in combined]
    deduped = list(dict.fromkeys(hazards))

    if deduped:
        return {
            "level": "critical",
            "hazards_detected": deduped,
            "warning_message": (
                "CRITICAL ELECTRICAL HAZARD DETECTED: Keep all people and apprentices away "
                "from the affected equipment immediately. Do NOT attempt live testing or touch "
                "exposed/overheating parts. Only a competent, qualified electrician should isolate "
                "the supply if it can be done safely; otherwise stay clear and call qualified electrical assistance."
            ),
            "energized_work_prohibited": True,
        }

    if trade_slug == "electrical-work":
        return {
            "level": "standard",
            "hazards_detected": [],
            "warning_message": (
                "Electrical Safety Policy: Never work on energized circuits or encourage apprentices "
                "to perform live testing. Only isolate circuits when safe for a competent person, "
                "verify zero voltage before inspection, and require qualified electrical review before approval."
            ),
            "energized_work_prohibited": True,
        }

    return {
        "level": "none",
        "hazards_detected": [],
        "warning_message": "",
        "energized_work_prohibited": False,
    }


def evaluate_adaptive_interview_state(
    *,
    trade_slug: str,
    language_code: str,
    topic: str,
    equipment_or_vehicle: str,
    initial_problem: str,
    qa_entries: List[Any],
    answer_revisions: Optional[List[Any]] = None,
    session_status: str = "in_progress",
) -> Dict[str, Any]:
    """Deterministically compute full adaptive interview state and next question."""
    fields = ELECTRICIAN_FIELDS if trade_slug == "electrical-work" else MOTORCYCLE_FIELDS
    field_by_key = {f.key: f for f in fields}

    known_facts: Dict[str, Any] = {}
    confidence: Dict[str, float] = {}
    unclear_facts: List[Dict[str, str]] = []
    conflicting_facts: List[Dict[str, Any]] = []
    unknown_fields: List[str] = []
    skipped_fields: List[str] = []
    questions_asked: List[str] = []
    clarified_fields: set[str] = set()
    resolved_conflicts: set[str] = set()
    unclassified_statements: List[str] = []
    original_statements: List[Dict[str, Any]] = []
    correction_history: List[Dict[str, Any]] = []

    if equipment_or_vehicle.strip():
        equip_key = "electrical_system" if trade_slug == "electrical-work" else "vehicle_make_model"
        _add_fact(known_facts, confidence, equip_key, equipment_or_vehicle.strip(), 0.95)

    for initial_chunk in (topic, initial_problem):
        if initial_chunk and initial_chunk.strip():
            _extract_from_statement(
                trade_slug, initial_chunk, known_facts, confidence, is_initial=True
            )

    # Track contradiction dimensions across answers
    observed_speeds: List[Tuple[str, str]] = []
    observed_models: List[str] = []
    if equipment_or_vehicle.strip():
        if trade_slug == "electrical-work":
            observed_models.append(equipment_or_vehicle.strip().lower())
        else:
            observed_models.extend(m.lower() for m in _detect_vehicle_models(equipment_or_vehicle))

    for spd in _extract_speed_descriptors(f"{topic} {initial_problem}"):
        observed_speeds.append((spd, initial_problem or topic))

    # Process each Q&A entry in chronological sequence
    for entry in qa_entries:
        q_key = getattr(entry, "question_key", "") or ""
        q_text = getattr(entry, "question_text", "") or ""
        ans_text = getattr(entry, "answer_text", "") or ""
        orig_text = getattr(entry, "original_answer_text", "") or ans_text
        status_tag = getattr(entry, "status_tag", "answered")
        is_skipped = bool(getattr(entry, "is_skipped", False))
        seq_no = getattr(entry, "sequence_no", 0)

        original_statements.append(
            {
                "sequence_no": seq_no,
                "question_key": q_key,
                "original_text": orig_text,
                "current_text": ans_text,
                "was_corrected": orig_text != ans_text,
            }
        )

        if orig_text != ans_text:
            correction_history.append(
                {
                    "sequence_no": seq_no,
                    "question_key": q_key,
                    "original_text": orig_text,
                    "corrected_text": ans_text,
                }
            )

        base_key = q_key.removeprefix("clarify_").removeprefix("resolve_conflict_")
        if q_key.startswith("clarify_"):
            clarified_fields.add(base_key)
        elif q_key.startswith("resolve_conflict_"):
            resolved_conflicts.add(base_key)
        elif base_key in field_by_key and base_key not in questions_asked:
            questions_asked.append(base_key)
        elif q_text and q_text not in questions_asked:
            questions_asked.append(q_key or q_text)

        if is_skipped or status_tag == "skipped":
            if base_key in field_by_key and base_key not in skipped_fields:
                skipped_fields.append(base_key)
            continue

        if status_tag == "unknown" or _is_unknown_text(ans_text):
            if base_key in field_by_key and base_key not in unknown_fields:
                unknown_fields.append(base_key)
            # Clear prior ambiguity if user explicitly said I don't know
            unclear_facts = [u for u in unclear_facts if u["field"] != base_key]
            continue

        is_ambig, ambig_reason = _is_ambiguous_answer(ans_text, base_key)
        if is_ambig and base_key in field_by_key:
            if base_key not in clarified_fields:
                unclear_facts = [u for u in unclear_facts if u["field"] != base_key]
                unclear_facts.append({"field": base_key, "reason": ambig_reason})
            else:
                unclassified_statements.append(ans_text)
            continue

        # Clear ambiguity if a follow-up clarification answered it cleanly
        unclear_facts = [u for u in unclear_facts if u["field"] != base_key]

        # Contradiction check 1: conflicting speeds (bike) or operating modes
        new_speeds = _extract_speed_descriptors(ans_text)
        for new_spd in new_speeds:
            for prev_spd, prev_raw in observed_speeds:
                if prev_spd != new_spd:
                    conflict_key = "conditions_and_speed" if trade_slug != "electrical-work" else "operating_conditions_load"
                    is_numeric_diff = prev_spd.endswith("km/h") and new_spd.endswith("km/h")
                    is_mode_diff = {prev_spd, new_spd} == {"low_speed", "high_speed"}
                    if (is_numeric_diff or is_mode_diff) and conflict_key not in resolved_conflicts:
                        conflicting_facts.append(
                            {
                                "field": conflict_key,
                                "previous_value": prev_spd,
                                "new_value": new_spd,
                                "summary": f"Earlier statement mentioned '{prev_spd}' ({prev_raw[:60]}), while later answer mentions '{new_spd}'.",
                            }
                        )
            observed_speeds.append((new_spd, ans_text))

        # Contradiction check 2: conflicting vehicle/equipment identity
        if trade_slug != "electrical-work":
            new_models = [m.lower() for m in _detect_vehicle_models(ans_text)]
            for nm in new_models:
                if observed_models and nm not in observed_models and "vehicle_make_model" not in resolved_conflicts:
                    conflicting_facts.append(
                        {
                            "field": "vehicle_make_model",
                            "previous_value": observed_models[0],
                            "new_value": nm,
                            "summary": f"Vehicle model changed from '{observed_models[0]}' to '{nm}'.",
                        }
                    )
                if nm not in observed_models:
                    observed_models.append(nm)
        else:
            if base_key == "electrical_system" and "electrical_system" in known_facts:
                prev_sys = str(known_facts["electrical_system"]).lower()
                ans_lower = ans_text.lower()
                if prev_sys and prev_sys not in ans_lower and ans_lower not in prev_sys:
                    if any(sys_word in ans_lower for sys_word in _ELEC_SYSTEMS):
                        if "electrical_system" not in resolved_conflicts and not q_key.startswith("resolve_conflict_"):
                            conflicting_facts.append(
                                {
                                    "field": "electrical_system",
                                    "previous_value": known_facts["electrical_system"],
                                    "new_value": ans_text,
                                    "summary": f"Equipment changed from '{known_facts['electrical_system']}' to '{ans_text}'.",
                                }
                            )

        # Contradiction check 3: electrical single-room vs whole-house power loss
        if trade_slug == "electrical-work":
            combined_prev = " ".join(
                str(v) for v in known_facts.values()
            ).lower()
            if ("one room" in combined_prev and "entire house" in ans_text.lower()) or (
                "entire house" in combined_prev and "one room" in ans_text.lower()
            ):
                if "circuit_location" not in resolved_conflicts:
                    conflicting_facts.append(
                        {
                            "field": "circuit_location",
                            "previous_value": "earlier scope",
                            "new_value": ans_text,
                            "summary": "Conflicting outage scope (one room vs entire house).",
                        }
                    )

        # Assign directly to target field while upholding epistemic rules
        if base_key in field_by_key:
            is_hyp = any(m in ans_text.lower() for m in _HYPOTHESIS_MARKERS)
            if base_key == "confirmed_findings" and is_hyp:
                hyp_target = "suspected_causes" if trade_slug == "electrical-work" else "possible_causes"
                _add_fact(known_facts, confidence, hyp_target, [ans_text], 0.6)
            elif base_key in ("symptoms", "possible_causes", "suspected_causes", "confirmed_findings", "diagnostic_observations", "previous_observations", "tools_and_equipment", "safety_precautions"):
                _add_fact(known_facts, confidence, base_key, [ans_text], 0.85 if not is_hyp else 0.6)
            else:
                _add_fact(known_facts, confidence, base_key, ans_text, 0.9)

        # Extract secondary facts embedded in the answer
        _extract_from_statement(
            trade_slug, ans_text, known_facts, confidence, is_initial=False, target_field=base_key
        )

    # Include explicit revision records if persisted separately
    if answer_revisions:
        for rev in answer_revisions:
            correction_history.append(
                {
                    "qa_id": getattr(rev, "qa_id", None),
                    "revision_no": getattr(rev, "revision_no", 1),
                    "previous_text": getattr(rev, "previous_text", ""),
                    "new_text": getattr(rev, "new_text", ""),
                    "reason": getattr(rev, "reason", "User correction"),
                }
            )

    # Deduplicate conflicts by field keeping latest
    deduped_conflicts: Dict[str, Dict[str, Any]] = {}
    for c in conflicting_facts:
        if c["field"] not in resolved_conflicts:
            deduped_conflicts[c["field"]] = c
    active_conflicts = list(deduped_conflicts.values())

    missing_facts: List[str] = []
    questions_awaiting: List[Dict[str, str]] = []

    for spec in fields:
        is_covered = (
            spec.key in known_facts
            or spec.key in unknown_fields
            or spec.key in skipped_fields
        )
        if not is_covered:
            missing_facts.append(spec.key)
            if spec.key not in questions_asked:
                questions_awaiting.append(
                    {
                        "question_key": spec.key,
                        "label": spec.label,
                        "question_text": _select_question_text(spec, language_code),
                        "reason": "missing_required" if spec.required else "missing_optional",
                    }
                )

    # Select ONE next adaptive question
    next_question: Optional[Dict[str, str]] = None
    if session_status not in ("completed", "archived"):
        if active_conflicts:
            conflict = active_conflicts[0]
            c_field = conflict["field"]
            next_question = {
                "question_key": f"resolve_conflict_{c_field}",
                "label": f"Clarify Conflict ({field_by_key.get(c_field, fields[0]).label})",
                "question_text": (
                    f"Earlier you noted '{conflict['previous_value']}', and later '{conflict['new_value']}'. "
                    f"Which value is accurate for {field_by_key.get(c_field, fields[0]).label}?"
                ),
                "reason": "conflict_resolution",
            }
        elif unclear_facts:
            unclear = unclear_facts[0]
            u_spec = field_by_key.get(unclear["field"])
            if u_spec is not None and u_spec.key not in clarified_fields:
                next_question = {
                    "question_key": f"clarify_{u_spec.key}",
                    "label": f"Clarify {u_spec.label}",
                    "question_text": u_spec.clarification_en or _select_question_text(u_spec, language_code),
                    "reason": "clarification_needed",
                }

        if next_question is None:
            # Prefer required missing fields first; avoid unnecessary optional questions once core facts are known
            required_awaiting = [q for q in questions_awaiting if q["reason"] == "missing_required"]
            if required_awaiting:
                next_question = required_awaiting[0]
            elif len(qa_entries) < 4 and questions_awaiting:
                next_question = questions_awaiting[0]

    required_keys = [f.key for f in fields if f.required]
    covered_required = sum(
        1
        for k in required_keys
        if k in known_facts or k in unknown_fields or k in skipped_fields
    )
    completion_percent = (
        int(round((covered_required / len(required_keys)) * 100)) if required_keys else 100
    )
    interview_sufficient = (
        len([f for f in fields if f.required and f.key not in known_facts and f.key not in unknown_fields and f.key not in skipped_fields])
        == 0
        and len(active_conflicts) == 0
        and len(unclear_facts) == 0
    )

    all_texts = [topic, equipment_or_vehicle, initial_problem] + [
        getattr(e, "answer_text", "") for e in qa_entries
    ]
    safety_alert = _evaluate_electrical_safety(trade_slug, all_texts)

    return {
        "trade_slug": trade_slug,
        "engine": "deterministic_rule_based_v1",
        "known_facts": known_facts,
        "missing_facts": missing_facts,
        "unclear_facts": unclear_facts,
        "conflicting_facts": active_conflicts,
        "questions_asked": questions_asked,
        "questions_awaiting": questions_awaiting,
        "unknown_fields": unknown_fields,
        "skipped_fields": skipped_fields,
        "confidence_scores": confidence,
        "original_statements": original_statements,
        "correction_history": correction_history,
        "unclassified_statements": unclassified_statements,
        "next_question": next_question,
        "interview_sufficient": interview_sufficient,
        "completion_percent": completion_percent,
        "safety_alert": safety_alert,
    }
