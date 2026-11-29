import { mergeTranscriptSegment, normalizeUnicodeTranscript } from "./voiceEngine";

export type TranscriptSegmentSource = "final" | "provisional" | "manual";

export interface TranscriptSegment {
  id: string;
  text: string;
  locale: string;
  timestamp: string;
  sessionToken: number;
  resultIndex: number;
  source: TranscriptSegmentSource;
  needsReview?: boolean;
  confidence?: number;
}

export interface TranscriptCheckpoint {
  segments: TranscriptSegment[];
  finalTranscript: string;
  originalRecognizedTranscript: string;
  elapsedSeconds: number;
  savedAt: string;
}

function stripTrailingPunct(s: string): string {
  return s.replace(/[,.;:!?।]+$/gu, "").toLowerCase();
}

/**
 * Reconcile a trailing provisional segment in place when a corresponding final
 * recognition result arrives, preventing duplicate text across silence/restart/pause.
 */
export function reconcileProvisionalSegment(
  existing: TranscriptSegment[],
  incomingText: string,
  meta: {
    locale: string;
    sessionToken: number;
    resultIndex: number;
    confidence?: number;
  }
): TranscriptSegment[] | null {
  const clean = normalizeUnicodeTranscript(incomingText);
  if (!clean) return null;

  const last = existing[existing.length - 1];
  if (!last || last.source !== "provisional") {
    return null;
  }

  const lastCore = stripTrailingPunct(last.text);
  const cleanCore = stripTrailingPunct(clean);
  const sameInstance = last.sessionToken === meta.sessionToken;
  const overlapsProvisional =
    lastCore.length > 0 &&
    (cleanCore === lastCore || cleanCore.startsWith(lastCore));

  if (!sameInstance && !overlapsProvisional) {
    return null;
  }

  const updated = [...existing];
  updated[updated.length - 1] = {
    id: `${meta.sessionToken}-${meta.resultIndex}-${existing.length - 1}`,
    text: clean,
    locale: meta.locale,
    timestamp: new Date().toISOString(),
    sessionToken: meta.sessionToken,
    resultIndex: meta.resultIndex,
    source: "final",
    needsReview: false,
    confidence: meta.confidence,
  };
  return updated;
}

/**
 * Append a browser-finalized recognition segment into an ordered list without
 * duplicating repeated indices/phrases or overwriting earlier segments.
 * If the trailing segment is a provisional segment from the same instance,
 * reconcile/upgrade it in place when finalized.
 */
export function appendFinalSegment(
  existing: TranscriptSegment[],
  incomingText: string,
  meta: {
    locale: string;
    sessionToken: number;
    resultIndex: number;
    confidence?: number;
  }
): TranscriptSegment[] {
  const clean = normalizeUnicodeTranscript(incomingText);
  if (!clean) return existing;

  // Prevent duplicate processing for the same sessionToken + resultIndex
  const alreadyProcessedIndex = existing.some(
    (seg) =>
      seg.source === "final" &&
      seg.sessionToken === meta.sessionToken &&
      seg.resultIndex === meta.resultIndex
  );
  if (alreadyProcessedIndex) {
    return existing;
  }

  const reconciled = reconcileProvisionalSegment(existing, clean, meta);
  if (reconciled) {
    return reconciled;
  }

  const last = existing[existing.length - 1];
  if (last && last.sessionToken === meta.sessionToken) {
    if (stripTrailingPunct(last.text) === stripTrailingPunct(clean)) {
      if (clean.length > last.text.length) {
        const updated = [...existing];
        updated[updated.length - 1] = { ...last, text: clean };
        return updated;
      }
      return existing;
    }
  }

  return [
    ...existing,
    {
      id: `${meta.sessionToken}-${meta.resultIndex}-${existing.length}`,
      text: clean,
      locale: meta.locale,
      timestamp: new Date().toISOString(),
      sessionToken: meta.sessionToken,
      resultIndex: meta.resultIndex,
      source: "final",
      needsReview: false,
      confidence: meta.confidence,
    },
  ];
}

/**
 * Preserve unfinalized interim speech as a provisional segment (marked needsReview)
 * when recognition ends, pauses, stops, or restarts, without duplicating text
 * already finalized by the same recognition instance.
 */
export function appendProvisionalSegment(
  existing: TranscriptSegment[],
  interimText: string,
  meta: {
    locale: string;
    sessionToken: number;
  }
): TranscriptSegment[] {
  const clean = normalizeUnicodeTranscript(interimText);
  if (!clean) return existing;

  const cleanCore = stripTrailingPunct(clean);
  const last = existing[existing.length - 1];

  if (last && last.sessionToken === meta.sessionToken) {
    const lastCore = stripTrailingPunct(last.text);
    if (last.source === "final") {
      // Already finalized by this same instance
      if (lastCore === cleanCore || (cleanCore.length > 0 && lastCore.endsWith(cleanCore))) {
        return existing;
      }
    } else if (last.source === "provisional") {
      if (lastCore === cleanCore) {
        return existing;
      }
      const updated = [...existing];
      updated[updated.length - 1] = {
        ...last,
        text: clean,
        timestamp: new Date().toISOString(),
      };
      return updated;
    }
  }

  return [
    ...existing,
    {
      id: `prov-${meta.sessionToken}-${existing.length}`,
      text: clean,
      locale: meta.locale,
      timestamp: new Date().toISOString(),
      sessionToken: meta.sessionToken,
      resultIndex: -2,
      source: "provisional",
      needsReview: true,
    },
  ];
}

/**
 * Join ordered segments into a single transcript string while preserving
 * all earlier text and legitimate repeated words across separate instances.
 */
export function joinTranscriptSegments(segments: TranscriptSegment[]): string {
  let result = "";
  let prevSessionToken: number | null = null;
  let prevSource: TranscriptSegmentSource | null = null;
  for (const seg of segments) {
    const clean = normalizeUnicodeTranscript(seg.text);
    if (!clean) continue;
    if (!result) {
      result = clean;
    } else if (
      prevSessionToken !== null &&
      prevSessionToken === seg.sessionToken &&
      prevSource === "final" &&
      seg.source === "final"
    ) {
      result = mergeTranscriptSegment(result, clean);
    } else {
      result = `${result} ${clean}`;
    }
    prevSessionToken = seg.sessionToken;
    prevSource = seg.source;
  }
  return result;
}

export function countTranscriptWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/u).length;
}

const CHECKPOINT_PREFIX = "kr_transcript_checkpoint_v1:";

export function saveTranscriptCheckpoint(
  checkpointKey: string | undefined,
  data: TranscriptCheckpoint
): void {
  if (!checkpointKey || typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${CHECKPOINT_PREFIX}${checkpointKey}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function loadTranscriptCheckpoint(
  checkpointKey: string | undefined
): TranscriptCheckpoint | null {
  if (!checkpointKey || typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(`${CHECKPOINT_PREFIX}${checkpointKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TranscriptCheckpoint>;
    if (!Array.isArray(parsed.segments) || typeof parsed.finalTranscript !== "string") {
      return null;
    }
    return {
      segments: parsed.segments.map((seg) => ({
        ...seg,
        source: seg.source ?? "final",
      })),
      finalTranscript: parsed.finalTranscript,
      originalRecognizedTranscript:
        typeof parsed.originalRecognizedTranscript === "string"
          ? parsed.originalRecognizedTranscript
          : parsed.finalTranscript,
      elapsedSeconds: typeof parsed.elapsedSeconds === "number" ? parsed.elapsedSeconds : 0,
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function clearTranscriptCheckpoint(checkpointKey: string | undefined): void {
  if (!checkpointKey || typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(`${CHECKPOINT_PREFIX}${checkpointKey}`);
  } catch {
    // Ignore storage errors
  }
}
