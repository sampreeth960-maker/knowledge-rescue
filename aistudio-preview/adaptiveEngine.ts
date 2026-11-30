/**
 * AI Studio Preview-Only Compatibility Layer — Deterministic Adaptive Interview & Guide Builder.
 *
 * Implements the rule-based trade field schemas, safety hazard detection, completeness
 * tracking, and non-hallucinating draft guide synthesis for all 5 trades in Node.js preview mode.
 * Does NOT replace the original Python implementation in /backend/app/services/.
 */

import type {
  AdaptiveInterviewState,
  AdaptiveQuestion,
  AdaptiveSafetyAlert,
  CompletenessAssessment,
  CompletenessDimension,
  GuideStep,
  InterviewQAEntry,
  InterviewSession,
} from "./types.ts";

export interface FieldSpec {
  key: string;
  label: string;
  required: boolean;
  question_en: string;
  question_te?: string;
  question_hi?: string;
  category: string;
  importance_level: string;
  safety_classification: string;
}

export const TRADE_FIELD_SPECS: Record<string, FieldSpec[]> = {
  "motorcycle-mechanics": [
    {
      key: "vehicle_make_model",
      label: "Vehicle Make & Model",
      required: true,
      question_en: "Which motorcycle make, model, or engine cc has this issue?",
      question_te: "ఈ సమస్య ఏ బైక్ మోడల్ లేదా ఎన్ని cc బండిలో వస్తోంది?",
      question_hi: "यह समस्या किस बाइक मॉडल या कितने cc की मोटरसाइकिल में आ रही है?",
      category: "Vehicle Identification",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "problem_description",
      label: "Problem Description",
      required: true,
      question_en: "What main problem did the customer report when bringing the bike in?",
      question_te: "కస్టమర్ బండి తెచ్చినప్పుడు చెప్పిన ప్రధాన సమస్య ఏమిటి?",
      question_hi: "ग्राहक ने बाइक लाते समय मुख्य समस्या क्या बताई?",
      category: "Problem Intake",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "symptoms",
      label: "Observed Symptoms",
      required: true,
      question_en: "What exact sound, vibration, smoke, or riding symptom do you observe?",
      question_te: "మీరు గమనించిన ఖచ్చితమైన శబ్దం, వైబ్రేషన్ లేదా లక్షణం ఏమిటి?",
      question_hi: "आपको कौन सा सटीक शोर, कंपन, धुआं या लक्षण दिख रहा है?",
      category: "Symptoms",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "conditions_and_speed",
      label: "Conditions & Speed",
      required: true,
      question_en: "At what speed, gear, engine temperature, or riding load does the problem occur?",
      question_te: "ఏ వేగం, గేర్, ఇంజిన్ వేడి లేదా లోడ్ వద్ద ఈ సమస్య వస్తుంది?",
      question_hi: "यह समस्या किस स्पीड, गियर, इंजन तापमान या लोड पर आती है?",
      category: "Operating Conditions",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "problem_location",
      label: "Problem Location",
      required: true,
      question_en: "Which part or area of the motorcycle is the fault coming from (rear wheel, clutch cover, carburettor, front fork, etc.)?",
      question_te: "బండిలో ఏ భాగం నుండి (వెనుక చక్రం, క్లచ్, కార్బ్యురేటర్, ఇంజిన్) ఈ సమస్య వస్తోంది?",
      question_hi: "मोटरसाइकिल के किस हिस्से से (पिछला पहिया, क्लच, कार्बोरेटर, इंजन) समस्या आ रही है?",
      category: "Location",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "diagnostic_observations",
      label: "Diagnostic Observations",
      required: true,
      question_en: "What physical checks or measurements have you already observed on the bike?",
      question_te: "మీరు ఇప్పటివరకు బండిపై చేసిన తనిఖీలు లేదా కొలతల్లో ఏమి కనిపించింది?",
      question_hi: "आपने अब तक बाइक की जांच में क्या देखा या नापा है?",
      category: "Diagnostics",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "possible_causes",
      label: "Possible Causes (Suspected)",
      required: false,
      question_en: "What possible causes do you suspect before opening or confirming?",
      question_te: "విడిభాగాలు విప్పే ముందు మీరు అనుమానిస్తున్న కారణాలు ఏమిటి?",
      question_hi: "पार्ट्स खोलने से पहले आपको कौन से संभावित कारण लगते हैं?",
      category: "Cause Hypotheses",
      importance_level: "medium",
      safety_classification: "standard",
    },
    {
      key: "confirmed_findings",
      label: "Confirmed Findings",
      required: false,
      question_en: "Which exact worn, loose, or damaged part was confirmed after inspection?",
      question_te: "తనిఖీ తర్వాత ఖచ్చితంగా నిర్ధారించిన లోపం లేదా పాడైన పార్ట్ ఏమిటి?",
      question_hi: "जांच के बाद कौन सा खराब या ढीला पार्ट पक्का कन्फर्म हुआ?",
      category: "Confirmed Diagnosis",
      importance_level: "medium",
      safety_classification: "standard",
    },
    {
      key: "tools_and_equipment",
      label: "Tools & Equipment",
      required: true,
      question_en: "Which spanners, gauges, multimeter, or special tools are required for this job?",
      question_te: "ఈ రిపేర్‌కు ఏ స్పానర్లు, గేజ్‌లు లేదా టూల్స్ అవసరం?",
      question_hi: "इस मरम्मत के लिए कौन से पाना, गेज या विशेष टूल चाहिए?",
      category: "Tools",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "repair_steps",
      label: "Repair Steps",
      required: true,
      question_en: "Walk through the exact step-by-step repair or adjustment procedure.",
      question_te: "రిపేర్ లేదా అడ్జస్ట్‌మెంట్ చేసే దశలవారీ విధానాన్ని చెప్పండి.",
      question_hi: "मरम्मत या एडजस्टमेंट की चरण-दर-चरण प्रक्रिया बताएं।",
      category: "Procedure",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "safety_precautions",
      label: "Safety Precautions",
      required: true,
      question_en: "What safety precautions (center stand, fuel shutoff, hot exhaust, battery disconnect) must an apprentice follow?",
      question_te: "అప్రెంటిస్ పాటించాల్సిన భద్రతా జాగ్రత్తలు (సెంటర్ స్టాండ్, వేడి ఎగ్జాస్ట్, ఇంధనం) ఏమిటి?",
      question_hi: "अप्रेंटिस को कौन सी सुरक्षा सावधानियां (सेंटर स्टैंड, गर्म एग्जॉस्ट, फ्यूल बंद) रखनी चाहिए?",
      category: "Safety",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "post_repair_verification",
      label: "Verification After Repair",
      required: true,
      question_en: "How do you test and verify that the motorcycle is safe and fixed before delivery?",
      question_te: "రిపేర్ పూర్తయిన తర్వాత బండి సరిగా ఉందని ఎలా పరీక్షిస్తారు?",
      question_hi: "मरम्मत के बाद डिलीवरी से पहले बाइक ठीक हुई है या नहीं, यह कैसे जांचते हैं?",
      category: "Verification",
      importance_level: "high",
      safety_classification: "safety_critical",
    },
  ],
  "electrical-work": [
    {
      key: "electrical_system",
      label: "Electrical System or Equipment",
      required: true,
      question_en: "Which electrical system, panel, appliance, or motor is affected?",
      question_te: "ఏ ఎలక్ట్రికల్ సిస్టమ్, బోర్డు, సాకెట్ లేదా మోటార్‌లో సమస్య ఉంది?",
      question_hi: "कौन सा इलेक्ट्रिकल सिस्टम, पैनल, सॉकेट या मोटर प्रभावित है?",
      category: "System Identification",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "circuit_location",
      label: "Circuit or Equipment Location",
      required: true,
      question_en: "Where is this circuit or equipment located (kitchen, bathroom geyser line, main DB, pump room, etc.)?",
      question_te: "ఈ సర్క్యూట్ లేదా పరికరం ఎక్కడ ఉంది (వంటగది, మెయిన్ బోర్డ్, బాత్రూమ్ లైన్)?",
      question_hi: "यह सर्किट या उपकरण किस जगह पर है (रसोई, मेन DB, बाथरूम लाइन, पंप रूम)?",
      category: "Location",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "observed_fault",
      label: "Observed Fault",
      required: true,
      question_en: "What exact electrical fault was reported or observed first?",
      question_te: "మొదట గమనించిన ఖచ్చితమైన ఎలక్ట్రికల్ లోపం ఏమిటి?",
      question_hi: "सबसे पहले कौन सी इलेक्ट्रिकल खराबी देखी या बताई गई?",
      category: "Fault Intake",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "operating_conditions_load",
      label: "Operating Conditions & Load",
      required: true,
      question_en: "Under what operating conditions or appliance load does this fault happen?",
      question_te: "ఏ లోడ్ లేదా పరిస్థితుల్లో (ఉదా: హీటర్ ఆన్ చేసినప్పుడు) ఈ లోపం వస్తుంది?",
      question_hi: "यह खराबी किस लोड या स्थिति (जैसे हीटर चालू करने पर) में होती है?",
      category: "Operating Conditions",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "symptoms",
      label: "Observed Symptoms",
      required: true,
      question_en: "What symptoms are visible (tripping, flickering, slow speed, humming, sparks, burning smell, or shock)?",
      question_te: "కనిపిస్తున్న లక్షణాలు ఏమిటి (ట్రిప్ అవ్వడం, స్లోగా తిరగడం, స్పార్క్స్, వాసన)?",
      question_hi: "क्या लक्षण दिख रहे हैं (ट्रिप होना, धीमा चलना, चिंगारी, जलने की गंध)?",
      category: "Symptoms",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "safety_precautions",
      label: "Safety Precautions & Safe Isolation",
      required: true,
      question_en: "What isolation steps and PPE keep people away from danger before any competent electrician inspects the circuit?",
      question_te: "తనిఖీకి ముందు మెయిన్ స్విచ్ ఆఫ్ చేయడం మరియు ఇతరులను దూరంగా ఉంచే భద్రతా చర్యలు ఏమిటి?",
      question_hi: "किसी योग्य इलेक्ट्रीशियन द्वारा जांच से पहले सप्लाई बंद करने और लोगों को दूर रखने की सुरक्षा सावधानियां क्या हैं?",
      category: "Isolation & Safety",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "previous_observations",
      label: "Previous Observations",
      required: true,
      question_en: "What prior checks or visual observations were noted safely without touching energized conductors?",
      question_te: "లైవ్ వైర్లు తాకకుండా బయటి నుండి గమనించిన విషయాలు ఏమిటి?",
      question_hi: "लाइव तारों को छुए बिना सुरक्षित रूप से पहले क्या देखा गया?",
      category: "Diagnostics",
      importance_level: "high",
      safety_classification: "safety_critical",
    },
    {
      key: "suspected_causes",
      label: "Suspected Causes (Hypotheses)",
      required: false,
      question_en: "What causes do you suspect (pending de-energized verification)?",
      category: "Cause Hypotheses",
      importance_level: "medium",
      safety_classification: "standard",
    },
    {
      key: "confirmed_findings",
      label: "Confirmed Findings",
      required: false,
      question_en: "Once safely isolated and proved dead by a qualified electrician, what fault was confirmed?",
      category: "Confirmed Diagnosis",
      importance_level: "medium",
      safety_classification: "safety_critical",
    },
    {
      key: "tools_and_equipment",
      label: "Insulated Tools & Instruments",
      required: true,
      question_en: "Which insulated tools, voltage tester, or dead-circuit meter does a qualified electrician need?",
      category: "Tools",
      importance_level: "high",
      safety_classification: "safety_critical",
    },
    {
      key: "work_performed",
      label: "Work Performed (De-energized Procedure)",
      required: true,
      question_en: "Outline the safe de-energized repair steps performed by a qualified electrician.",
      category: "Procedure",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "verification",
      label: "Safe Re-energization & Verification",
      required: true,
      question_en: "How does a qualified electrician verify earthing, polarity, insulation resistance, and breaker operation?",
      category: "Verification",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
  ],
  plumbing: [
    {
      key: "plumbing_system_location",
      label: "Plumbing System & Location",
      required: true,
      question_en: "Where is the plumbing line or fixture located (bathroom, kitchen sink, overhead tank, borewell riser, inspection chamber, or concealed wall)?",
      question_te: "ప్లంబింగ్ లైన్ లేదా ఫిక్స్‌చర్ ఎక్కడ ఉంది (బాత్రూమ్, కిచెన్ సింక్, ట్యాంక్ లైన్, గోడ లోపలి పైప్)?",
      question_hi: "प्लंबिंग लाइन या फिटिंग कहाँ स्थित है (बाथरूम, किचन सिंक, ओवरहेड टैंक, छिपी दीवार लाइन)?",
      category: "Location",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "pipe_material_diameter",
      label: "Pipe Material & Diameter",
      required: true,
      question_en: "What pipe material and nominal diameter are installed (CPVC, uPVC, PPR, GI, CI, or copper; 15mm-110mm)?",
      category: "Materials",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "supply_drainage_type",
      label: "Water Supply / Drainage Type",
      required: true,
      question_en: "Is this a cold supply, hot-water geyser line, pressurized pump line, greywater drain, or soil stack?",
      category: "System Type",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "problem_description",
      label: "Observed Leakage or Blockage",
      required: true,
      question_en: "What leakage, blockage, pressure loss, or backflow fault was observed?",
      category: "Problem Intake",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "fittings_components",
      label: "Fittings & Components",
      required: true,
      question_en: "Which fittings, valves, seals, or traps are involved (angle cock, ball valve, elbow, union, P-trap, washer)?",
      category: "Components",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "symptoms",
      label: "Observed Symptoms",
      required: true,
      question_en: "What visible signs appear (continuous drip at thread, damp wall patch, slow drain gurgle, sewer odor, water hammer)?",
      category: "Symptoms",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "tools_and_equipment",
      label: "Plumbing Tools & Consumables",
      required: true,
      question_en: "Which pipe wrenches, cutters, drain auger, Teflon tape, or primer/solvent cement are required?",
      category: "Tools",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "repair_steps",
      label: "Inspection & Repair Procedure",
      required: true,
      question_en: "Walk step-by-step through isolating, cleaning, jointing/clearing, and setting cure time.",
      category: "Procedure",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "safety_precautions",
      label: "Safety Precautions & Isolation",
      required: true,
      question_en: "What precautions cover hot-water pressure draining, chemical/solvent fumes, confined manholes, and isolating nearby electrical geyser/pump circuits?",
      category: "Safety",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "testing_verification",
      label: "Testing & Verification",
      required: true,
      question_en: "How do you pressure-test, check dry tissue around joints, and verify drainage flow without leaks?",
      category: "Verification",
      importance_level: "high",
      safety_classification: "standard",
    },
  ],
  carpentry: [
    {
      key: "work_type",
      label: "Type of Carpentry Work",
      required: true,
      question_en: "What type of carpentry work is this (door frame, window shutter, cabinet fitting, mortise joinery, roof truss, or furniture repair)?",
      category: "Work Type",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "wood_material",
      label: "Material & Wood Type",
      required: true,
      question_en: "Which wood species or engineered board is used (teak, sal, pine, marine ply, MDF, blockboard, laminate)?",
      category: "Materials",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "dimensions_measurements",
      label: "Dimensions & Measurements",
      required: true,
      question_en: "What are the exact board thickness, cut length, clearance gap, or plumb/level measurements?",
      category: "Measurements",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "joint_construction",
      label: "Joint Type & Construction Method",
      required: true,
      question_en: "Which joint type and fastening method is used (mortise and tenon, dovetail, butt, dado, dowel, concealed hinge, or screws)?",
      category: "Joinery",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "problem_description",
      label: "Observed Defect or Problem",
      required: true,
      question_en: "What defect, misalignment, binding, or structural damage was reported or observed?",
      category: "Problem Intake",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "symptoms",
      label: "Observed Symptoms & Fit Issues",
      required: true,
      question_en: "What physical symptoms appear (swelling, binding at latch, warping, split grain, stripped screw holes, squeaking)?",
      category: "Symptoms",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "tools_and_equipment",
      label: "Carpentry Tools & Equipment",
      required: true,
      question_en: "Which hand tools, power tools, measuring gauges, and clamps are required?",
      category: "Tools",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "work_steps",
      label: "Work & Repair Procedure",
      required: true,
      question_en: "Walk step-by-step through the marking, cutting, fitting, or repair sequence.",
      category: "Procedure",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "finishing_treatment",
      label: "Finishing, Sealing & Surface Treatment",
      required: true,
      question_en: "What sanding grit, edge-banding, anti-termite treatment, primer, or polish/sealant finishes the surface?",
      category: "Finishing",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "safety_precautions",
      label: "Power-Tool, Dust & PPE Safety",
      required: true,
      question_en: "What power-tool guards, push sticks, workpiece clamping, dust mask/respirator, and eye/ear PPE are mandatory?",
      category: "Safety",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
    {
      key: "post_work_verification",
      label: "Verification & Maintenance Check",
      required: true,
      question_en: "How do you verify squareness, latch clearance, smooth movement, and advise future moisture care?",
      category: "Verification",
      importance_level: "high",
      safety_classification: "standard",
    },
  ],
  welding: [
    {
      key: "fabrication_task",
      label: "Fabrication or Repair Task",
      required: true,
      question_en: "What fabrication or structural repair task is being performed (gate frame, stair railing, gusset bracket, chassis crack, pipe flange)?",
      category: "Task Scope",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "base_material_thickness",
      label: "Base Material & Thickness",
      required: true,
      question_en: "What base metal and thickness is used (mild steel, galvanized MS, SS 304, cast iron, aluminum; thickness in mm or gauge)?",
      category: "Materials",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "joint_position",
      label: "Joint Type & Welding Position",
      required: true,
      question_en: "What joint design and welding position apply (butt, T/fillet, lap, corner; flat 1G/1F, horizontal 2F, vertical 3G, overhead 4G)?",
      category: "Joint Design",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "welding_process_equipment",
      label: "Welding Process & Equipment",
      required: true,
      question_en: "Which welding process, machine setup, and amperage/polarity range are used (SMAW/stick, MIG/CO2, TIG, oxy-acetylene)?",
      category: "Process Setup",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "problem_description",
      label: "Observed Defect or Structural Failure",
      required: true,
      question_en: "What structural crack, distortion, weld defect, or fit-up gap needs correction?",
      category: "Problem Intake",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "symptoms",
      label: "Observed Weld & Inspection Symptoms",
      required: true,
      question_en: "What symptoms appeared (porosity pinholes, slag inclusion, undercut, burn-through, cracking, bowing/distortion)?",
      category: "Symptoms",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "tools_and_equipment",
      label: "Fabrication Tools & Safety Gear",
      required: true,
      question_en: "Which grinder, chipping hammer, wire brush, welding clamps/jigs, fire blanket, and measuring tools are required?",
      category: "Tools",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "work_steps",
      label: "Preparation & Welding Procedure",
      required: true,
      question_en: "Walk step-by-step through edge cleaning, tack sequence, distortion control, weld passes, and inter-pass deslagging.",
      category: "Procedure",
      importance_level: "critical",
      safety_classification: "standard",
    },
    {
      key: "finishing_quality_checks",
      label: "Finishing & Quality Checks",
      required: true,
      question_en: "What slag cleaning, flush grinding limits, visual/penetrant crack checks, squareness verification, and anti-rust primer apply?",
      category: "Verification",
      importance_level: "high",
      safety_classification: "standard",
    },
    {
      key: "safety_precautions",
      label: "PPE, Fire, Fumes & Gas Cylinder Safety",
      required: true,
      question_en: "What arc-flash PPE (shade helmet, leather apron/gloves), fume extraction, 10m fire clearance, and chained upright cylinder precautions are mandatory?",
      category: "Safety",
      importance_level: "critical",
      safety_classification: "safety_critical",
    },
  ],
};

export const TRADE_CHECKLIST_KEYS: Record<string, string[]> = {
  "motorcycle-mechanics": [
    "problem_accurate",
    "vehicle_info_correct",
    "observations_recorded",
    "causes_separated",
    "procedure_reviewed",
    "safety_present",
    "verification_documented",
  ],
  "electrical-work": [
    "equipment_circuit_reviewed",
    "observations_accurate",
    "causes_separated",
    "no_live_circuit_instructions",
    "safety_warnings_correct",
    "qualified_electrician_review",
    "verification_documented",
  ],
  carpentry: [
    "work_wood_dimensions_reviewed",
    "joint_construction_checked",
    "observations_recorded",
    "causes_separated",
    "procedure_finishing_reviewed",
    "power_tool_dust_ppe_present",
    "verification_documented",
  ],
  plumbing: [
    "system_pipe_reviewed",
    "observations_recorded",
    "causes_separated",
    "repair_procedure_reviewed",
    "hot_water_chemical_electrical_safety_present",
    "pressure_leak_testing_documented",
    "verification_documented",
  ],
  welding: [
    "material_thickness_position_reviewed",
    "process_filler_reviewed",
    "observations_recorded",
    "causes_separated",
    "arc_fire_fume_cylinder_safety_present",
    "procedure_finishing_reviewed",
    "verification_documented",
  ],
};

function pickQuestionText(spec: FieldSpec, languageCode: string): string {
  if (languageCode === "te" && spec.question_te) return spec.question_te;
  if (languageCode === "hi" && spec.question_hi) return spec.question_hi;
  return spec.question_en;
}

export function evaluateTradeSafety(tradeSlug: string, texts: string[]): AdaptiveSafetyAlert {
  const combined = texts.join(" ").toLowerCase();
  const hazards: string[] = [];

  if (tradeSlug === "electrical-work") {
    const elecPairs: Array<[string, string]> = [
      ["shock", "electric shock"],
      ["spark", "sparks / arcing"],
      ["burning smell", "burning smell"],
      ["exposed wire", "exposed wire"],
      ["bare wire", "bare conductor"],
      ["overheat", "overheating"],
      ["live", "energized circuit risk"],
    ];
    for (const [needle, label] of elecPairs) {
      if (combined.includes(needle) && !hazards.includes(label)) hazards.push(label);
    }
    return {
      level: hazards.length > 0 ? "critical" : "standard",
      hazards_detected: hazards,
      warning_message:
        hazards.length > 0
          ? `CRITICAL ELECTRICAL HAZARD ALERT (${hazards.join(", ")}): Isolate main supply safely and prove dead. Apprentices must NEVER work on energized circuits.`
          : "Electrical Safety Policy: Never work on energized circuits. Only a qualified electrician may isolate supply, lock out/tag out, and prove dead.",
      energized_work_prohibited: true,
    };
  }

  const tradePairs: Record<string, Array<[string, string]>> = {
    carpentry: [
      ["kickback", "saw kickback hazard"],
      ["unguarded", "unguarded power saw/cutter"],
      ["mdf dust", "MDF fine dust inhalation"],
      ["live wire", "hidden electrical hazard"],
    ],
    plumbing: [
      ["boiling water", "hot water scald hazard"],
      ["scald", "hot water scald hazard"],
      ["manhole", "confined space manhole hazard"],
      ["sewer gas", "toxic sewer gas hazard"],
      ["acid", "corrosive drain chemical risk"],
      ["geyser live", "water + live electricity shock hazard"],
    ],
    welding: [
      ["arc flash", "UV arc flash eye/skin burn risk"],
      ["galvanized", "toxic zinc fume exposure"],
      ["fuel tank", "explosive vapor / fuel vessel welding risk"],
      ["gas leak", "flammable gas cylinder leak"],
      ["flashback", "oxy-fuel flashback hazard"],
    ],
    "motorcycle-mechanics": [
      ["fuel leak", "flammable petrol leak risk"],
      ["hot exhaust", "exhaust burn hazard"],
      ["battery spark", "battery short-circuit spark risk"],
    ],
  };

  for (const [needle, label] of tradePairs[tradeSlug] ?? []) {
    if (combined.includes(needle) && !hazards.includes(label)) hazards.push(label);
  }

  const standardPolicy: Record<string, string> = {
    carpentry:
      "Carpentry Safety Policy: Keep saw and router guards installed, clamp stock firmly, use push sticks, and wear eye, ear, and N95 dust PPE.",
    plumbing:
      "Plumbing Safety Policy: Shut off main valves and depressurize hot-water lines before opening joints; isolate nearby electrical geyser/pump breakers.",
    welding:
      "Welding Safety Policy: Wear shade 10-12 helmet, leather gauntlets/apron, clear flammables within 10m, extract fumes, and NEVER weld sealed fuel drums.",
    "motorcycle-mechanics":
      "Workshop Safety Policy: Place motorcycle securely on center stand on level ground, shut off fuel tap, and allow exhaust/engine covers to cool.",
  };

  return {
    level: hazards.length > 0 ? "critical" : "standard",
    hazards_detected: hazards,
    warning_message:
      hazards.length > 0
        ? `CRITICAL HAZARD ALERT (${hazards.join(", ")}): ${standardPolicy[tradeSlug] ?? ""}`
        : standardPolicy[tradeSlug] ?? "",
    energized_work_prohibited: false,
  };
}

export function buildAdaptiveState(
  session: Pick<
    InterviewSession,
    "trade_slug" | "language_code" | "topic" | "equipment_or_vehicle" | "initial_problem" | "qa_entries"
  >
): AdaptiveInterviewState {
  const tradeSlug = session.trade_slug || "motorcycle-mechanics";
  const fields = TRADE_FIELD_SPECS[tradeSlug] ?? TRADE_FIELD_SPECS["motorcycle-mechanics"];
  const knownFacts: Record<string, unknown> = {};
  const questionsAsked: string[] = [];
  const unknownFields: string[] = [];
  const skippedFields: string[] = [];
  const notApplicableFields: string[] = [];
  const confidenceScores: Record<string, number> = {};
  const originalStatements: Array<Record<string, unknown>> = [];
  const correctionHistory: Array<Record<string, unknown>> = [];

  // Seed initial context if provided at session creation
  const primaryEquipKey = fields[0]?.key ?? "vehicle_make_model";
  const problemKey = tradeSlug === "electrical-work" ? "observed_fault" : "problem_description";
  if (session.equipment_or_vehicle?.trim()) {
    knownFacts[primaryEquipKey] = session.equipment_or_vehicle.trim();
    confidenceScores[primaryEquipKey] = 0.85;
  }
  if (session.initial_problem?.trim()) {
    knownFacts[problemKey] = session.initial_problem.trim();
    confidenceScores[problemKey] = 0.85;
  }

  for (const qa of session.qa_entries) {
    const baseKey = qa.question_key
      .replace(/^clarify_/, "")
      .replace(/^resolve_conflict_/, "");
    if (!questionsAsked.includes(baseKey)) {
      questionsAsked.push(baseKey);
    }

    originalStatements.push({
      qa_id: qa.id,
      sequence_no: qa.sequence_no,
      question_key: qa.question_key,
      original_text: qa.original_answer_text || qa.answer_text,
      current_text: qa.answer_text,
      status_tag: qa.status_tag,
    });

    if (qa.original_answer_text && qa.original_answer_text !== qa.answer_text) {
      correctionHistory.push({
        qa_id: qa.id,
        question_key: baseKey,
        previous: qa.original_answer_text,
        updated: qa.answer_text,
      });
    }

    if (qa.status_tag === "skipped" || qa.is_skipped) {
      if (!skippedFields.includes(baseKey)) skippedFields.push(baseKey);
      continue;
    }
    if (qa.status_tag === "unknown") {
      if (!unknownFields.includes(baseKey)) unknownFields.push(baseKey);
      continue;
    }
    if (qa.status_tag === "not_applicable") {
      if (!notApplicableFields.includes(baseKey)) notApplicableFields.push(baseKey);
      continue;
    }

    const answer = qa.answer_text.trim();
    if (!answer) continue;

    // Map generic "symptom" key from demo seed cleanly to "symptoms"
    const normalizedKey = baseKey === "symptom" ? "symptoms" : baseKey;
    const isListField = [
      "symptoms",
      "diagnostic_observations",
      "previous_observations",
      "possible_causes",
      "suspected_causes",
      "confirmed_findings",
      "tools_and_equipment",
      "repair_steps",
      "work_steps",
      "work_performed",
      "safety_precautions",
    ].includes(normalizedKey);

    if (isListField) {
      const items = answer
        .split(/\r?\n|;\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
      const prev = Array.isArray(knownFacts[normalizedKey])
        ? (knownFacts[normalizedKey] as string[])
        : [];
      const merged = [...prev];
      for (const item of items) {
        if (!merged.includes(item)) merged.push(item);
      }
      knownFacts[normalizedKey] = merged;
    } else {
      knownFacts[normalizedKey] = answer;
    }
    confidenceScores[normalizedKey] = 0.92;
  }

  const missingFacts: string[] = [];
  const questionsAwaiting: AdaptiveQuestion[] = [];
  const dimensions: CompletenessDimension[] = [];

  for (const spec of fields) {
    const val = knownFacts[spec.key];
    const hasValue = Array.isArray(val) ? val.length > 0 : Boolean(val && String(val).trim());
    const isUnknown = unknownFields.includes(spec.key);
    const isSkipped = skippedFields.includes(spec.key);
    const isNA = notApplicableFields.includes(spec.key);

    if (!hasValue && !isNA) {
      if (spec.required) {
        missingFacts.push(spec.key);
      }
      if (!isSkipped && !isUnknown) {
        questionsAwaiting.push({
          question_key: spec.key,
          label: spec.label,
          question_text: pickQuestionText(spec, session.language_code),
          reason: spec.required
            ? `Required ${tradeSlug} capture field not yet recorded.`
            : `Optional depth question to distinguish suspected vs confirmed findings.`,
          question_id: `${tradeSlug}:${spec.key}`,
          category: spec.category,
          importance_level: spec.importance_level,
          safety_classification: spec.safety_classification,
          question_intent: `Capture ${spec.label.toLowerCase()} verbatim from experienced worker.`,
          expected_information: spec.label,
        });
      }
    }

    const status: CompletenessDimension["status"] = hasValue
      ? "provided"
      : isUnknown
        ? "uncertain"
        : spec.safety_classification === "safety_critical" && spec.required
          ? "requires_expert_verification"
          : "not_provided";

    dimensions.push({
      key: spec.key,
      label: spec.label,
      status,
      summary: hasValue
        ? Array.isArray(val)
          ? (val as string[]).join("; ")
          : String(val)
        : isUnknown
          ? "Marked as unknown by worker"
          : isSkipped
            ? "Skipped during interview"
            : "Not yet provided",
      expert_verification_required:
        spec.safety_classification === "safety_critical" || tradeSlug === "electrical-work",
    });
  }

  const requiredFields = fields.filter((f) => f.required);
  const answeredRequired = requiredFields.filter((f) => !missingFacts.includes(f.key)).length;
  const completionPercent =
    requiredFields.length > 0
      ? Math.round((answeredRequired / requiredFields.length) * 100)
      : 100;

  const safetyTexts = [
    session.topic,
    session.equipment_or_vehicle,
    session.initial_problem,
    ...session.qa_entries.map((q) => q.answer_text),
  ];
  const safetyAlert = evaluateTradeSafety(tradeSlug, safetyTexts);

  const providedCount = dimensions.filter((d) => d.status === "provided").length;
  const notProvidedCount = dimensions.filter((d) => d.status === "not_provided").length;
  const uncertainCount = dimensions.filter((d) => d.status === "uncertain").length;
  const expertCount = dimensions.filter(
    (d) => d.status === "requires_expert_verification"
  ).length;

  const completenessAssessment: CompletenessAssessment = {
    dimensions,
    provided_count: providedCount,
    not_provided_count: notProvidedCount,
    uncertain_count: uncertainCount,
    conflicting_count: 0,
    expert_verification_count: expertCount,
    critical_gaps: missingFacts.slice(0, 6),
    technical_correctness_verified: false,
    completeness_note:
      "AI Studio preview deterministic completeness tracker (in-memory). Human expert review is required before apprentice publication.",
    bank_total_questions: fields.length,
    bank_asked_count: questionsAsked.length,
  };

  return {
    trade_slug: tradeSlug,
    engine: "aistudio_preview_deterministic_rules",
    known_facts: knownFacts,
    missing_facts: missingFacts,
    unclear_facts: [],
    conflicting_facts: [],
    questions_asked: questionsAsked,
    questions_awaiting: questionsAwaiting,
    unknown_fields: unknownFields,
    skipped_fields: skippedFields,
    not_applicable_fields: notApplicableFields,
    asked_bank_question_ids: questionsAsked.map((k) => `${tradeSlug}:${k}`),
    confidence_scores: confidenceScores,
    original_statements: originalStatements,
    correction_history: correctionHistory,
    unclassified_statements: [],
    next_question: questionsAwaiting[0] ?? null,
    interview_sufficient: missingFacts.length === 0 || answeredRequired >= Math.min(5, requiredFields.length),
    completion_percent: completionPercent,
    safety_alert: safetyAlert,
    completeness_assessment: completenessAssessment,
    safety_disclaimer:
      tradeSlug === "electrical-work"
        ? "Electrical Work guides require qualified Electrician Reviewer approval before apprentices can view them."
        : "Draft guides generated from interviews must be reviewed and approved before apprentices can access them.",
  };
}

function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }
  return [];
}

export function synthesizeDraftFromSession(session: InterviewSession): {
  title: string;
  summary: string;
  equipment_details: string;
  circuit_or_location: string;
  problem_description: string;
  conditions: string;
  symptoms: string[];
  possible_causes: string[];
  diagnostic_observations: string[];
  diagnostic_history: string[];
  confirmed_findings: string[];
  tools_required: string[];
  safety_warnings: string[];
  steps: GuideStep[];
  missing_fields: string[];
  field_sources: Record<string, string>;
  correction_history: Array<Record<string, unknown>>;
  trade_metadata: Record<string, unknown>;
  verification_notes: string;
} {
  const adaptive = session.adaptive_state ?? buildAdaptiveState(session);
  const known = adaptive.known_facts;
  const slug = session.trade_slug || "motorcycle-mechanics";

  let equipment = session.equipment_or_vehicle || "";
  let circuitLocation = "";
  let problemDesc = session.initial_problem || "";
  let conditions = "";
  let observations: string[] = [];
  let diagnosticHistory: string[] = [];
  let possibleCauses: string[] = [];
  let rawSteps: string[] = [];
  let verificationNotes = "";
  const tradeMetadata: Record<string, unknown> = {};

  if (slug === "electrical-work") {
    equipment = String(known.electrical_system || equipment).trim();
    circuitLocation = String(known.circuit_location || "").trim();
    problemDesc = String(known.observed_fault || problemDesc).trim();
    conditions = String(known.operating_conditions_load || "").trim();
    observations = asStringList(known.previous_observations);
    possibleCauses = asStringList(known.suspected_causes);
    rawSteps = asStringList(known.work_performed);
    verificationNotes = String(known.verification || "").trim();
  } else if (slug === "carpentry") {
    const wood = String(known.wood_material || equipment).trim();
    const dims = String(known.dimensions_measurements || "").trim();
    equipment = wood && dims ? `${wood} (${dims})` : wood || dims;
    const workType = String(known.work_type || "").trim();
    const joint = String(known.joint_construction || "").trim();
    circuitLocation = [workType, joint].filter(Boolean).join(" · ");
    problemDesc = String(known.problem_description || problemDesc).trim();
    conditions = dims || workType;
    rawSteps = asStringList(known.work_steps);
    const finishing = String(known.finishing_treatment || "").trim();
    if (finishing) {
      diagnosticHistory = [`Finishing / Treatment: ${finishing}`];
      tradeMetadata.finishing_treatment = finishing;
    }
    if (workType) tradeMetadata.work_type = workType;
    if (wood) tradeMetadata.wood_material = wood;
    if (dims) tradeMetadata.dimensions_measurements = dims;
    if (joint) tradeMetadata.joint_construction = joint;
    verificationNotes = String(known.post_work_verification || "").trim();
  } else if (slug === "plumbing") {
    equipment = String(known.pipe_material_diameter || equipment).trim();
    const loc = String(known.plumbing_system_location || "").trim();
    const fittings = String(known.fittings_components || "").trim();
    circuitLocation = [loc, fittings].filter(Boolean).join(" · ");
    problemDesc = String(known.problem_description || problemDesc).trim();
    conditions = String(known.supply_drainage_type || "").trim();
    rawSteps = asStringList(known.repair_steps);
    verificationNotes = String(known.testing_verification || "").trim();
    if (loc) tradeMetadata.plumbing_system_location = loc;
    if (equipment) tradeMetadata.pipe_material_diameter = equipment;
    if (conditions) tradeMetadata.supply_drainage_type = conditions;
    if (fittings) tradeMetadata.fittings_components = fittings;
  } else if (slug === "welding") {
    equipment = String(known.base_material_thickness || equipment).trim();
    const task = String(known.fabrication_task || "").trim();
    const jpos = String(known.joint_position || "").trim();
    circuitLocation = [task, jpos].filter(Boolean).join(" · ");
    problemDesc = String(known.problem_description || problemDesc).trim();
    conditions = String(known.welding_process_equipment || "").trim();
    rawSteps = asStringList(known.work_steps);
    verificationNotes = String(known.finishing_quality_checks || "").trim();
    if (task) tradeMetadata.fabrication_task = task;
    if (equipment) tradeMetadata.base_material_thickness = equipment;
    if (jpos) tradeMetadata.joint_position = jpos;
    if (conditions) tradeMetadata.welding_process_equipment = conditions;
  } else {
    equipment = String(known.vehicle_make_model || equipment).trim();
    circuitLocation = String(known.problem_location || "").trim();
    problemDesc = String(known.problem_description || problemDesc).trim();
    conditions = String(known.conditions_and_speed || "").trim();
    observations = asStringList(known.diagnostic_observations);
    possibleCauses = asStringList(known.possible_causes);
    rawSteps = asStringList(known.repair_steps);
    verificationNotes = String(known.post_repair_verification || "").trim();
  }

  const symptoms = asStringList(known.symptoms);
  const confirmedFindings = asStringList(known.confirmed_findings);
  const toolsRequired = asStringList(known.tools_and_equipment);
  const safetyWarnings = asStringList(known.safety_precautions);

  if (adaptive.safety_alert.warning_message && safetyWarnings.length === 0) {
    safetyWarnings.push(adaptive.safety_alert.warning_message);
  }

  const steps: GuideStep[] = rawSteps.map((instruction, idx) => ({
    step_number: idx + 1,
    instruction,
    check_point: "Captured directly from worker interview (AI Studio preview)",
  }));

  const fieldSources: Record<string, string> = {};
  for (const qa of session.qa_entries) {
    if (qa.status_tag === "answered") {
      fieldSources[qa.question_key] = `Q${qa.sequence_no}`;
    }
  }

  return {
    title: session.topic || `Captured ${session.trade_name ?? "Trade"} Guide`,
    summary: `Draft structured from interview session #${session.id} (${session.qa_entries.length} Q&A entries). Stored in ephemeral AI Studio preview memory.`,
    equipment_details: equipment,
    circuit_or_location: circuitLocation,
    problem_description: problemDesc,
    conditions,
    symptoms,
    possible_causes: possibleCauses,
    diagnostic_observations: observations,
    diagnostic_history: diagnosticHistory,
    confirmed_findings: confirmedFindings,
    tools_required: toolsRequired,
    safety_warnings: safetyWarnings,
    steps,
    missing_fields: adaptive.missing_facts,
    field_sources: fieldSources,
    correction_history: adaptive.correction_history,
    trade_metadata: tradeMetadata,
    verification_notes: verificationNotes,
  };
}

export function rebuildTranscript(
  session: InterviewSession
): { raw_text: string; normalized_text: string; word_count: number } {
  const rawParts: string[] = [];
  const normParts: string[] = [];

  if (session.initial_problem?.trim()) {
    rawParts.push(`Initial Problem Note: ${session.initial_problem.trim()}`);
    normParts.push(`Initial Problem: ${session.initial_problem.trim()}`);
  }

  session.qa_entries.forEach((qa: InterviewQAEntry) => {
    const answerDisplay =
      qa.status_tag === "answered"
        ? qa.answer_text
        : `[${qa.status_tag.toUpperCase()}] ${qa.answer_text || ""}`.trim();
    rawParts.push(`Q${qa.sequence_no}: ${qa.question_text}\nA${qa.sequence_no}: ${answerDisplay}`);
    normParts.push(`Q${qa.sequence_no}: ${qa.question_text} | A${qa.sequence_no}: ${answerDisplay}`);
  });

  const rawText = rawParts.join("\n\n");
  const normalizedText = normParts.join("\n");
  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0;
  return { raw_text: rawText, normalized_text: normalizedText, word_count: wordCount };
}
