export const LANGUAGE_LOCALE_MAP: Record<string, string> = {
  te: "te-IN",
  en: "en-IN",
  hi: "hi-IN",
  ta: "ta-IN",
  kn: "kn-IN",
  ml: "ml-IN",
};

export interface VoicePersonalityProfile {
  id: "master" | "apprentice";
  label: string;
  traits: string[];
  defaultSpeed: number;
  defaultPitch: number;
}

export const VOICE_PERSONALITIES: Record<"master" | "apprentice", VoicePersonalityProfile> = {
  master: {
    id: "master",
    label: "Master Mechanic",
    traits: ["Calm", "Mature", "Respectful", "Professional", "Patient"],
    defaultSpeed: 0.95,
    defaultPitch: 0.95,
  },
  apprentice: {
    id: "apprentice",
    label: "Apprentice",
    traits: ["Friendly", "Clear", "Encouraging", "Conversational"],
    defaultSpeed: 0.85,
    defaultPitch: 1.05,
  },
};

export function getLocaleForLanguage(languageCode: string): string {
  return LANGUAGE_LOCALE_MAP[languageCode] ?? "en-IN";
}

export function getLanguageLabelForLocale(locale: string): string {
  switch (locale) {
    case "te-IN":
      return "Telugu (te-IN)";
    case "en-IN":
      return "English (en-IN)";
    case "hi-IN":
      return "Hindi (hi-IN)";
    case "ta-IN":
      return "Tamil (ta-IN)";
    case "kn-IN":
      return "Kannada (kn-IN)";
    case "ml-IN":
      return "Malayalam (ml-IN)";
    default:
      return locale;
  }
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string; message?: string }) => void) | null;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionResultEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    length: number;
    [index: number]: { transcript: string; confidence?: number };
  }>;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.speechSynthesis?.speak === "function" &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export function getAvailableDeviceVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    return window.speechSynthesis.getVoices() ?? [];
  } catch {
    return [];
  }
}

/**
 * Find a matching browser voice strictly for the requested locale/language.
 * NEVER silently falls back to English when a non-English language is requested.
 */
export function findVoiceForLocale(
  voices: SpeechSynthesisVoice[],
  targetLocale: string,
  preferredVoiceURI?: string
): SpeechSynthesisVoice | null {
  const normalizedTarget = targetLocale.toLowerCase();
  const baseLang = normalizedTarget.split("-")[0];

  if (preferredVoiceURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (chosen && chosen.lang.toLowerCase().split("-")[0] === baseLang) {
      return chosen;
    }
  }

  const exactMatch = voices.find((v) => v.lang.toLowerCase() === normalizedTarget);
  if (exactMatch) return exactMatch;

  const baseMatch = voices.find(
    (v) => v.lang.toLowerCase().split("-")[0] === baseLang
  );
  return baseMatch ?? null;
}

export function stopGlobalSpeechPlayback(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore browser synthesis cancellation errors
  }
}

/**
 * Merge newly recognized final speech into an existing transcript without duplicating
 * repeated phrases or overlapping suffixes commonly emitted by Web Speech API.
 */
export function mergeTranscriptSegment(existing: string, incoming: string): string {
  const cleanIncoming = incoming.replace(/\s+/g, " ").trim();
  if (!cleanIncoming) return existing.trim();

  const cleanExisting = existing.replace(/\s+/g, " ").trim();
  if (!cleanExisting) return cleanIncoming;

  const existingLower = cleanExisting.toLowerCase();
  const incomingLower = cleanIncoming.toLowerCase();

  // Exact duplicate of the trailing segment
  if (existingLower === incomingLower || existingLower.endsWith(incomingLower)) {
    return cleanExisting;
  }

  // Overlap check: suffix of existing matches prefix of incoming (by words)
  const existingWords = cleanExisting.split(" ");
  const incomingWords = cleanIncoming.split(" ");
  const maxOverlap = Math.min(existingWords.length, incomingWords.length);

  for (let overlap = maxOverlap; overlap >= 1; overlap--) {
    const tail = existingWords.slice(-overlap).join(" ").toLowerCase();
    const head = incomingWords.slice(0, overlap).join(" ").toLowerCase();
    if (tail === head) {
      const remainder = incomingWords.slice(overlap).join(" ");
      return remainder ? `${cleanExisting} ${remainder}` : cleanExisting;
    }
  }

  return `${cleanExisting} ${cleanIncoming}`;
}

export function mapSpeechRecognitionError(errorCode?: string): string {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied or blocked by the browser. Allow microphone access in browser site settings or use the typed text fallback.";
    case "audio-capture":
      return "No active microphone was detected. Connect a microphone or use typed text input.";
    case "no-speech":
      return "No speech was detected before timeout. Speak clearly near the microphone or try again.";
    case "network":
      return "Browser speech recognition requires browser service connectivity and encountered a network error. Typed text fallback remains available.";
    case "language-not-supported":
      return "The browser speech recognizer does not support this language locale on this device. Use typed text input.";
    case "aborted":
      return "Voice recognition was stopped.";
    default:
      return "Voice recognition encountered an error. You can continue using typed text fallback.";
  }
}
