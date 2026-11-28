export interface ChecklistItemDef {
  key: string;
  label: string;
  critical?: boolean;
  optional?: boolean;
}

export interface TradeTerminology {
  slug: string;
  displayName: string;
  topicPlaceholder: string;
  equipmentLabel: string;
  equipmentPlaceholder: string;
  locationLabel: string;
  problemLabel: string;
  symptomsLabel: string;
  conditionsLabel: string;
  observationsLabel: string;
  historyHeading: string;
  causesLabel: string;
  findingsLabel: string;
  procedureLabel: string;
  safetyHeading: string;
  safetyPolicyText: string;
  verificationLabel: string;
  isElectrician: boolean;
  apprenticeSafetyBanner: string;
  suggestedQuickQuestions: string[];
  hazardKeywords: string[];
  checklistTitle: string;
  checklistItems: ChecklistItemDef[];
}

export const MOTORCYCLE_TERMINOLOGY: TradeTerminology = {
  slug: "motorcycle-mechanics",
  displayName: "Motorcycle Mechanic",
  topicPlaceholder: "e.g., Cold-start misfire on 125cc commuter bike",
  equipmentLabel: "Motorcycle / Equipment Details",
  equipmentPlaceholder: "e.g., Hero Splendor 100cc / Bajaj Pulsar 150 (BS4)",
  locationLabel: "Problem Location",
  problemLabel: "Problem Description",
  symptomsLabel: "Observed Symptoms",
  conditionsLabel: "Riding / Operating Conditions",
  observationsLabel: "Diagnostic Observations",
  historyHeading: "Diagnostic Notes",
  causesLabel: "Possible Causes (Unconfirmed)",
  findingsLabel: "Confirmed Diagnoses",
  procedureLabel: "Repair Procedure",
  safetyHeading: "Workshop Safety Precautions",
  safetyPolicyText:
    "Place motorcycles securely on the center stand, shut off fuel taps when opening lines, and allow hot exhausts to cool.",
  verificationLabel: "Road-Test & Repair Verification",
  isElectrician: false,
  apprenticeSafetyBanner:
    "Place motorcycles securely on the center stand, shut off fuel taps when opening lines, and allow hot exhausts to cool.",
  suggestedQuickQuestions: [
    "Why is a commuter motorcycle clutch slipping uphill?",
    "How to check clutch cable free play before opening the cover?",
    "What checks apply if a drum brake squeaks on braking?",
  ],
  hazardKeywords: ["fuel leak", "petrol spill", "spark plug fire", "hot exhaust"],
  checklistTitle: "Motorcycle Mechanic Verification Checklist",
  checklistItems: [
    { key: "problem_accurate", label: "Problem description is accurate." },
    { key: "vehicle_info_correct", label: "Vehicle information is correct." },
    { key: "observations_recorded", label: "Observations are accurately recorded." },
    { key: "causes_separated", label: "Possible and confirmed causes are distinguished." },
    { key: "procedure_reviewed", label: "Repair procedure is reviewed." },
    { key: "safety_present", label: "Safety precautions are present." },
    { key: "verification_documented", label: "Verification is documented where available.", optional: true },
  ],
};

export const ELECTRICIAN_TERMINOLOGY: TradeTerminology = {
  slug: "electrical-work",
  displayName: "Electrician",
  topicPlaceholder: "e.g., 30mA RCCB tripping on wet-area circuit",
  equipmentLabel: "Electrical System / Circuit or Equipment",
  equipmentPlaceholder: "e.g., Single-Phase 230V Distribution Board / 30mA RCCB Spur",
  locationLabel: "Circuit or Equipment Location",
  problemLabel: "Observed Fault",
  symptomsLabel: "Observed Fault Symptoms",
  conditionsLabel: "Operating Conditions & Load",
  observationsLabel: "Previous Diagnostic Observations",
  historyHeading: "Diagnostic History",
  causesLabel: "Suspected Causes",
  findingsLabel: "Confirmed Findings",
  procedureLabel: "Work Performed (De-energized Procedure)",
  safetyHeading: "Electrical Safety Notice",
  safetyPolicyText:
    "Never work on energized circuits. Isolate the main supply, lock out/tag out, and prove dead with a calibrated tester before inspecting conductors. Apprentices must only perform supervised, de-energized checks.",
  verificationLabel: "Dead-Circuit & Polarity Verification",
  isElectrician: true,
  apprenticeSafetyBanner:
    "SAFETY RULE: Never work on energized circuits. Isolate the main breaker, lock out, and verify zero voltage before touching conductors.",
  suggestedQuickQuestions: [
    "Why does a 30mA RCCB trip when a wet-area appliance turns on?",
    "What isolation steps are required before testing DB circuits?",
    "What should I do if I smell burning insulation near a socket?",
  ],
  hazardKeywords: [
    "spark",
    "sparks",
    "burning",
    "burn smell",
    "electric shock",
    "shock",
    "exposed conductor",
    "exposed wire",
    "bare wire",
    "overheating",
    "hot breaker",
    "smoke",
    "arcing",
  ],
  checklistTitle: "Electrician Verification Checklist",
  checklistItems: [
    { key: "equipment_circuit_reviewed", label: "Electrical equipment and circuit details are reviewed." },
    { key: "observations_accurate", label: "Observations are accurate." },
    { key: "causes_separated", label: "Suspected and confirmed causes are separated." },
    {
      key: "no_live_circuit_instructions",
      label: "No unsafe live-circuit instructions are present.",
      critical: true,
    },
    { key: "safety_warnings_correct", label: "Safety warnings are correct.", critical: true },
    {
      key: "qualified_electrician_review",
      label: "Qualified electrician review is completed (apprentices cannot approve).",
      critical: true,
    },
    { key: "verification_documented", label: "Verification is documented where available.", optional: true },
  ],
};

export const CARPENTRY_TERMINOLOGY: TradeTerminology = {
  slug: "carpentry",
  displayName: "Carpentry",
  topicPlaceholder: "e.g., Swollen teak main door binding at latch stile",
  equipmentLabel: "Material, Wood Type & Dimensions",
  equipmentPlaceholder: "e.g., Seasoned Teak Shutter (35mm thick) / 19mm Marine Plywood",
  locationLabel: "Work Type & Joint Method",
  problemLabel: "Observed Defect or Work Scope",
  symptomsLabel: "Observed Fit / Structural Symptoms",
  conditionsLabel: "Dimensions & Joinery Context",
  observationsLabel: "Inspection Observations",
  historyHeading: "Finishing & Surface Treatment",
  causesLabel: "Common / Suspected Causes",
  findingsLabel: "Confirmed Findings",
  procedureLabel: "Work & Finishing Procedure",
  safetyHeading: "Carpentry Power-Tool, Dust & PPE Safety",
  safetyPolicyText:
    "Keep saw and router guards installed, clamp stock firmly before cutting or drilling, use push sticks on table saws, and wear eye, ear, and N95 dust protection.",
  verificationLabel: "Alignment, Swing & Finish Verification",
  isElectrician: false,
  apprenticeSafetyBanner:
    "SAFETY RULE: Keep saw/cutter guards active, clamp timber securely, avoid loose clothing, and wear safety goggles plus an N95 dust mask.",
  suggestedQuickQuestions: [
    "How to trim and seal a damp-swollen teak door binding at the latch?",
    "What pilot-hole and finishing steps prevent hinge screw stripping in plywood?",
    "What PPE is required before routing or sanding MDF sheets?",
  ],
  hazardKeywords: [
    "kickback",
    "unguarded",
    "missing guard",
    "blade guard missing",
    "broken blade",
    "fine sawdust",
    "mdf dust",
    "dust cloud",
    "live wire",
  ],
  checklistTitle: "Carpentry Verification Checklist",
  checklistItems: [
    { key: "work_wood_dimensions_reviewed", label: "Work type, wood species, and dimensions are reviewed." },
    { key: "joint_construction_checked", label: "Joint construction method and fasteners are accurate." },
    { key: "observations_recorded", label: "Defect observations are accurately recorded." },
    { key: "causes_separated", label: "Possible and confirmed causes are distinguished." },
    { key: "procedure_finishing_reviewed", label: "Work procedure and finishing treatment are reviewed." },
    { key: "power_tool_dust_ppe_present", label: "Power-tool, cutting, dust, and PPE safety warnings are present.", critical: true },
    { key: "verification_documented", label: "Alignment and verification checks are documented.", optional: true },
  ],
};

export const PLUMBING_TERMINOLOGY: TradeTerminology = {
  slug: "plumbing",
  displayName: "Plumbing",
  topicPlaceholder: "e.g., Slow seep at bathroom 20mm CPVC hot-water elbow",
  equipmentLabel: "Pipe Material & Diameter",
  equipmentPlaceholder: "e.g., 20mm (3/4 inch) CPVC / 110mm SWR uPVC",
  locationLabel: "Plumbing System, Location & Fittings",
  problemLabel: "Observed Leakage or Blockage",
  symptomsLabel: "Observed Leak / Flow Symptoms",
  conditionsLabel: "Water Supply / Drainage Type",
  observationsLabel: "Diagnostic Observations",
  historyHeading: "Preventive Maintenance Guidance",
  causesLabel: "Possible Causes",
  findingsLabel: "Confirmed Findings",
  procedureLabel: "Inspection & Repair Procedure",
  safetyHeading: "Plumbing Pressure, Chemical, Confined-Space & Electrical Safety",
  safetyPolicyText:
    "Close main isolation valves and cool/depressurize hot-water geyser lines before opening joints; wear gloves/goggles with solvent or drain chemicals; verify manhole gas safety and isolate nearby geyser/pump electrical circuits.",
  verificationLabel: "Pressure Testing & Verification",
  isElectrician: false,
  apprenticeSafetyBanner:
    "SAFETY RULE: Drain and cool hot-water pressurized lines before loosening fittings, never mix acid cleaners, check gas before confined manholes, and isolate electrical geysers/pumps near water.",
  suggestedQuickQuestions: [
    "How to repair a leaking 20mm CPVC hot-water geyser elbow safely?",
    "What cure time applies before pressure-testing a freshly solvent-welded joint?",
    "What safety precautions apply before clearing a clogged inspection manhole?",
  ],
  hazardKeywords: [
    "boiling water",
    "scald",
    "sewer gas",
    "manhole",
    "confined space",
    "h2s",
    "acid",
    "caustic",
    "geyser live",
    "submersible wire",
  ],
  checklistTitle: "Plumbing Verification Checklist",
  checklistItems: [
    { key: "system_pipe_reviewed", label: "System location, pipe material/diameter, and supply/drain type reviewed." },
    { key: "observations_recorded", label: "Leakage or blockage observations are recorded." },
    { key: "causes_separated", label: "Possible and confirmed causes are separated." },
    { key: "repair_procedure_reviewed", label: "Inspection, repair, and cure steps are reviewed." },
    { key: "hot_water_chemical_electrical_safety_present", label: "Hot-water, chemical, confined-space, and electrical isolation safety present.", critical: true },
    { key: "pressure_leak_testing_documented", label: "Hydrostatic pressure / flow test procedure is documented." },
    { key: "verification_documented", label: "Verification and preventive maintenance are documented.", optional: true },
  ],
};

export const WELDING_TERMINOLOGY: TradeTerminology = {
  slug: "welding",
  displayName: "Welding & Fabrication",
  topicPlaceholder: "e.g., Porosity and distortion on 3mm MS gate frame fillet weld",
  equipmentLabel: "Base Material & Plate/Pipe Thickness",
  equipmentPlaceholder: "e.g., 3mm Mild Steel (MS) Box Section / 5mm SS 304",
  locationLabel: "Fabrication Task & Joint Position",
  problemLabel: "Observed Weld Defect or Failure",
  symptomsLabel: "Observed Weld / Metal Symptoms",
  conditionsLabel: "Welding Process, Amps & Filler/Electrode",
  observationsLabel: "Inspection & Fit-Up Findings",
  historyHeading: "Finishing & Quality Checks",
  causesLabel: "Possible Causes",
  findingsLabel: "Confirmed Findings",
  procedureLabel: "Preparation & Welding Procedure",
  safetyHeading: "Welding Arc-Flash, Fire, Fumes & Gas Cylinder Safety",
  safetyPolicyText:
    "Wear shade 10-12 helmet, leather gauntlets/apron, and goggles for grinding; screen arc flash, keep flammables 10m clear with CO2/ABC extinguisher, extract galvanized/alloy fumes, chain cylinders upright, and NEVER weld fuel/chemical drums.",
  verificationLabel: "Finishing & Post-Weld Quality Inspection",
  isElectrician: false,
  apprenticeSafetyBanner:
    "SAFETY RULE: Use shade-rated helmet and leather PPE against arc flash and hot spatter, extract fumes (especially galvanized steel), clear flammables 10m away, chain gas cylinders upright, and NEVER weld closed fuel/chemical tanks.",
  suggestedQuickQuestions: [
    "Why does SMAW E6013 fillet welding produce porosity on oily or damp MS steel?",
    "How to control distortion when welding a mild steel gate frame?",
    "What fume and PPE precautions apply before welding galvanized GI pipe?",
  ],
  hazardKeywords: [
    "arc flash",
    "galvanized",
    "zinc fume",
    "fume",
    "fuel tank",
    "petrol drum",
    "diesel tank",
    "chemical drum",
    "acetylene leak",
    "gas leak",
    "flashback",
  ],
  checklistTitle: "Welding & Fabrication Verification Checklist",
  checklistItems: [
    { key: "material_thickness_position_reviewed", label: "Base material, thickness, task, and joint position reviewed." },
    { key: "process_filler_reviewed", label: "Welding process, machine settings, and electrode/filler reviewed." },
    { key: "observations_recorded", label: "Fit-up and inspection observations are recorded." },
    { key: "causes_separated", label: "Possible and confirmed defect causes are separated." },
    { key: "arc_fire_fume_cylinder_safety_present", label: "Arc-flash, burn, fire, fume, and gas-cylinder safety warnings present.", critical: true },
    { key: "procedure_finishing_reviewed", label: "Preparation, weld passes, deslagging, and finishing checks reviewed." },
    { key: "verification_documented", label: "Post-weld quality verification is documented.", optional: true },
  ],
};

const TERMINOLOGY_MAP: Record<string, TradeTerminology> = {
  "motorcycle-mechanics": MOTORCYCLE_TERMINOLOGY,
  "electrical-work": ELECTRICIAN_TERMINOLOGY,
  carpentry: CARPENTRY_TERMINOLOGY,
  plumbing: PLUMBING_TERMINOLOGY,
  welding: WELDING_TERMINOLOGY,
};

export function getTradeTerminology(tradeSlug?: string | null): TradeTerminology {
  if (tradeSlug && TERMINOLOGY_MAP[tradeSlug]) {
    return TERMINOLOGY_MAP[tradeSlug];
  }
  return MOTORCYCLE_TERMINOLOGY;
}

export const TRADE_METADATA_LABELS: Record<string, string> = {
  work_type: "Type of Carpentry Work",
  wood_material: "Material & Wood Type",
  dimensions_measurements: "Dimensions & Measurements",
  joint_construction: "Joint Type & Construction Method",
  finishing_treatment: "Finishing, Sealing & Surface Treatment",
  plumbing_system_location: "Plumbing System & Location",
  pipe_material_diameter: "Pipe Material & Diameter",
  supply_drainage_type: "Supply / Drainage Type",
  fittings_components: "Fittings & Components",
  preventive_maintenance: "Preventive Maintenance",
  fabrication_task: "Fabrication or Repair Task",
  base_material_thickness: "Base Material & Thickness",
  joint_position: "Joint Type & Welding Position",
  welding_process_equipment: "Welding Process & Equipment",
  electrode_filler: "Electrode or Filler Material",
  finishing_quality_checks: "Finishing & Quality Checks",
};

const ALL_HAZARD_KEYWORDS = Array.from(
  new Set(
    Object.values(TERMINOLOGY_MAP).flatMap((term) => term.hazardKeywords)
  )
);

export function detectElectricalHazards(texts: string[]): string[] {
  const combined = texts.join(" ").toLowerCase();
  return ELECTRICIAN_TERMINOLOGY.hazardKeywords.filter((kw) => combined.includes(kw));
}

export function detectTradeHazards(texts: string[], tradeSlug?: string | null): string[] {
  const combined = texts.join(" ").toLowerCase();
  const specific = tradeSlug && TERMINOLOGY_MAP[tradeSlug]
    ? TERMINOLOGY_MAP[tradeSlug].hazardKeywords
    : ALL_HAZARD_KEYWORDS;
  const secondaryElec = tradeSlug !== "electrical-work" ? ELECTRICIAN_TERMINOLOGY.hazardKeywords : [];
  return Array.from(new Set([...specific, ...secondaryElec])).filter((kw) =>
    combined.includes(kw)
  );
}

export interface LanguageSupportInfo {
  code: string;
  locale: string;
  name: string;
  nativeName: string;
  supportTier: "primary" | "partial";
  uiCopyStatus: string;
  captureStatus: string;
  speechNote: string;
  sampleGreeting: string;
}

export const LANGUAGE_CAPABILITIES: LanguageSupportInfo[] = [
  {
    code: "en",
    locale: "en-IN",
    name: "English",
    nativeName: "English",
    supportTier: "primary",
    uiCopyStatus: "Full UI navigation, forms, and structured guide labels",
    captureStatus: "Local structured interview & text fallback verified",
    speechNote: "Uses en-IN locale when browser speech recognition/synthesis is available",
    sampleGreeting: "Preserving hands-on workshop knowledge for the next generation.",
  },
  {
    code: "te",
    locale: "te-IN",
    name: "Telugu",
    nativeName: "తెలుగు",
    supportTier: "primary",
    uiCopyStatus: "Primary pilot script support (Noto Sans Telugu) & core labels",
    captureStatus: "Unicode Telugu capture, editing, and guide storage verified",
    speechNote: "Targets te-IN locale; device support varies. Typed Telugu fallback always works without switching silently to English.",
    sampleGreeting: "నైపుణ్య అనుభవాన్ని భద్రపరచడం, తదుపరి తరానికి అందించడం.",
  },
  {
    code: "hi",
    locale: "hi-IN",
    name: "Hindi",
    nativeName: "हिन्दी",
    supportTier: "partial",
    uiCopyStatus: "Partial UI labels (Devanagari script supported across forms/guides)",
    captureStatus: "Local Unicode Hindi capture and transcript persistence supported",
    speechNote: "Targets hi-IN locale; requires browser/OS Hindi voice & speech support",
    sampleGreeting: "अनुभवी कारीगरों का व्यावहारिक ज्ञान सुरक्षित रखें।",
  },
  {
    code: "ta",
    locale: "ta-IN",
    name: "Tamil",
    nativeName: "தமிழ்",
    supportTier: "partial",
    uiCopyStatus: "Configured metadata & Unicode Tamil script storage",
    captureStatus: "Text capture and guide attribution supported; UI remains mostly English",
    speechNote: "Targets ta-IN locale; requires browser/OS Tamil voice & speech support",
    sampleGreeting: "அனுபவ அறிவை பாதுகாத்து அடுத்த தலைமுறைக்கு வழங்குவோம்.",
  },
  {
    code: "kn",
    locale: "kn-IN",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    supportTier: "partial",
    uiCopyStatus: "Configured metadata & Unicode Kannada script storage",
    captureStatus: "Text capture and guide attribution supported; UI remains mostly English",
    speechNote: "Targets kn-IN locale; requires browser/OS Kannada voice & speech support",
    sampleGreeting: "ಅನುಭವದ ಜ್ಞಾನವನ್ನು ಸಂರಕ್ಷಿಸಿ ಮುಂದಿನ ಪೀಳಿಗೆಗೆ ತಲುಪಿಸೋಣ.",
  },
  {
    code: "ml",
    locale: "ml-IN",
    name: "Malayalam",
    nativeName: "മലയാളം",
    supportTier: "partial",
    uiCopyStatus: "Configured metadata & Unicode Malayalam script storage",
    captureStatus: "Text capture and guide attribution supported; UI remains mostly English",
    speechNote: "Targets ml-IN locale; requires browser/OS Malayalam voice & speech support",
    sampleGreeting: "അനുഭവജ്ഞാനം സംരക്ഷിച്ച് അടുത്ത തലമുറയ്ക്ക് കൈമാറാം.",
  },
];
