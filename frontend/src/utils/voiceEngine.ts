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
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  onsoundend?: (() => void) | null;
  onaudioend?: (() => void) | null;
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

export function formatRecordingDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function normalizeUnicodeTranscript(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?।])/gu, "$1")
    .trim();
}

/**
 * Merge newly recognized final speech into an existing transcript without duplicating
 * repeated phrases or overlapping suffixes commonly emitted by Web Speech API.
 * Preserves Unicode scripts (Telugu, Hindi, Tamil, Kannada, Malayalam) and punctuation.
 */
export function mergeTranscriptSegment(existing: string, incoming: string): string {
  const cleanIncoming = normalizeUnicodeTranscript(incoming);
  if (!cleanIncoming) return normalizeUnicodeTranscript(existing);

  const cleanExisting = normalizeUnicodeTranscript(existing);
  if (!cleanExisting) return cleanIncoming;

  const stripPunct = (s: string) => s.replace(/[,.;:!?।]+$/gu, "").toLowerCase();
  const existingCore = stripPunct(cleanExisting);
  const incomingCore = stripPunct(cleanIncoming);

  // Exact duplicate or punctuation refinement of the trailing segment
  if (incomingCore === existingCore) {
    return cleanIncoming.length >= cleanExisting.length ? cleanIncoming : cleanExisting;
  }
  if (existingCore.endsWith(incomingCore) && incomingCore.length > 0) {
    return cleanExisting;
  }

  // Overlap check: suffix of existing matches prefix of incoming (ignoring punctuation on tokens)
  const existingWords = cleanExisting.split(" ");
  const incomingWords = cleanIncoming.split(" ");
  const maxOverlap = Math.min(existingWords.length, incomingWords.length);

  for (let overlap = maxOverlap; overlap >= 1; overlap--) {
    const tail = existingWords.slice(-overlap).map(stripPunct).join(" ");
    const head = incomingWords.slice(0, overlap).map(stripPunct).join(" ");
    if (tail && tail === head) {
      const remainder = incomingWords.slice(overlap).join(" ");
      if (!remainder) {
        // Keep punctuated incoming version if it refined the tail
        const prefix = existingWords.slice(0, existingWords.length - overlap).join(" ");
        return prefix ? `${prefix} ${cleanIncoming}` : cleanIncoming;
      }
      return `${cleanExisting} ${remainder}`;
    }
  }

  return `${cleanExisting} ${cleanIncoming}`;
}

export function suggestsPoorRecognitionQuality(
  confidences: number[],
  noSpeechCount: number
): string | null {
  if (noSpeechCount >= 2) {
    return "Speech detection timed out repeatedly. If workshop background noise is loud or the mic is far away, reduce nearby noise or move closer, or use typed fallback.";
  }
  if (confidences.length >= 2) {
    const avg = confidences.reduce((sum, val) => sum + val, 0) / confidences.length;
    if (avg > 0 && avg < 0.65) {
      return "Recognition confidence is low, likely due to background noise or distant speech. Review the captured transcript carefully and correct any misheard technical terms.";
    }
  }
  return null;
}

export function mapSpeechRecognitionError(errorCode?: string, locale?: string): string {
  switch (errorCode) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied or blocked by the browser. Click the browser address-bar lock/mic icon to allow microphone access, or use the typed text fallback below.";
    case "audio-capture":
      return "No active microphone was detected. Check that a microphone is connected and selected in OS audio settings, or use typed text input.";
    case "no-speech":
      return "No speech was detected before timeout. Speak clearly near the microphone, reduce surrounding noise if possible, or continue typing below.";
    case "network":
      return "Browser speech recognition encountered a network error while contacting the browser speech service. Typed text fallback remains available offline.";
    case "language-not-supported":
      return `The browser speech recognizer does not support ${locale ?? "the selected language locale"} on this device. Your selected language stays preserved without switching to English — please use typed input.`;
    case "aborted":
      return "Voice recognition was stopped cleanly.";
    default:
      return "Voice recognition encountered an error. You can resume recording or continue using typed text fallback.";
  }
}
