export interface TradeTerminology {
  slug: string;
  displayName: string;
  equipmentLabel: string;
  equipmentPlaceholder: string;
  problemLabel: string;
  symptomsLabel: string;
  conditionsLabel: string;
  observationsLabel: string;
  causesLabel: string;
  findingsLabel: string;
  safetyHeading: string;
  verificationLabel: string;
  isElectrician: boolean;
  apprenticeSafetyBanner: string;
  suggestedQuickQuestions: string[];
}

export const MOTORCYCLE_TERMINOLOGY: TradeTerminology = {
  slug: "motorcycle-mechanics",
  displayName: "Motorcycle Mechanic",
  equipmentLabel: "Motorcycle / Equipment Details",
  equipmentPlaceholder: "e.g., Hero Splendor 100cc / Bajaj Pulsar 150 (BS4)",
  problemLabel: "Problem Description",
  symptomsLabel: "Observed Symptoms",
  conditionsLabel: "Riding / Operating Conditions",
  observationsLabel: "Diagnostic Observations",
  causesLabel: "Possible Causes (Unconfirmed)",
  findingsLabel: "Confirmed Diagnoses",
  safetyHeading: "Workshop Safety Precautions",
  verificationLabel: "Road-Test & Repair Verification",
  isElectrician: false,
  apprenticeSafetyBanner:
    "Place motorcycles securely on the center stand, shut off fuel taps when opening lines, and allow hot exhausts to cool.",
  suggestedQuickQuestions: [
    "Why is a commuter motorcycle clutch slipping uphill?",
    "How to check clutch cable free play before opening the cover?",
    "What checks apply if a drum brake squeaks on braking?",
  ],
};

export const ELECTRICIAN_TERMINOLOGY: TradeTerminology = {
  slug: "electrical-work",
  displayName: "Electrician",
  equipmentLabel: "Electrical System / Circuit or Equipment",
  equipmentPlaceholder: "e.g., Single-Phase 230V Distribution Board / 30mA RCCB Spur",
  problemLabel: "Observed Fault",
  symptomsLabel: "Observed Fault Symptoms",
  conditionsLabel: "Operating Conditions & Load",
  observationsLabel: "Previous Diagnostic Observations",
  causesLabel: "Suspected Causes",
  findingsLabel: "Confirmed Findings",
  safetyHeading: "Electrical Isolation & Safety Precautions",
  verificationLabel: "Dead-Circuit & Polarity Verification",
  isElectrician: true,
  apprenticeSafetyBanner:
    "SAFETY RULE: Never work on energized circuits. Isolate the main breaker, lock out, and verify zero voltage before touching conductors.",
  suggestedQuickQuestions: [
    "Why does a 30mA RCCB trip when a wet-area appliance turns on?",
    "What isolation steps are required before testing DB circuits?",
    "What should I do if I smell burning insulation near a socket?",
  ],
};

export function getTradeTerminology(tradeSlug?: string | null): TradeTerminology {
  if (tradeSlug === "electrical-work") {
    return ELECTRICIAN_TERMINOLOGY;
  }
  return MOTORCYCLE_TERMINOLOGY;
}

const ELECTRICAL_HAZARD_KEYWORDS = [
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
];

export function detectElectricalHazards(texts: string[]): string[] {
  const combined = texts.join(" ").toLowerCase();
  const matched = new Set<string>();
  for (const kw of ELECTRICAL_HAZARD_KEYWORDS) {
    if (combined.includes(kw)) {
      matched.add(kw);
    }
  }
  return Array.from(matched);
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
