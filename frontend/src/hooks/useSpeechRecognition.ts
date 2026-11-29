import { useCallback, useEffect, useRef, useState } from "react";
import { applySpeechGrammarBias } from "../utils/tradeVocabulary";
import {
  appendFinalSegment,
  appendProvisionalSegment,
  clearTranscriptCheckpoint,
  countTranscriptWords,
  joinTranscriptSegments,
  loadTranscriptCheckpoint,
  saveTranscriptCheckpoint,
  TranscriptSegment,
} from "../utils/transcriptManager";
import {
  formatRecordingDuration,
  getLocaleForLanguage,
  getSpeechRecognitionConstructor,
  mapSpeechRecognitionError,
  SpeechRecognitionLike,
  stopGlobalSpeechPlayback,
  suggestsPoorRecognitionQuality,
} from "../utils/voiceEngine";

export type RecognitionStatus =
  | "idle"
  | "requesting_permission"
  | "listening"
  | "waiting_for_speech"
  | "restarting"
  | "paused"
  | "stopping"
  | "stopped"
  | "unsupported"
  | "error";

export type AudioCaptureStatus =
  | "idle"
  | "capturing"
  | "paused"
  | "stopped"
  | "unavailable"
  | "error";

export type RecoveryState =
  | "idle"
  | "waiting"
  | "recovering"
  | "recovered"
  | "exhausted"
  | "unavailable";

export type MicPermissionState = "unknown" | "granted" | "denied" | "prompt" | "unsupported";

export interface TranscriptCorrectionEntry {
  originalText: string;
  correctedText: string;
  timestamp: string;
}

export interface SpeechDiagnosticEvent {
  timestamp: string;
  sessionId: number;
  instanceId: number;
  event: string;
  rawText?: string;
  isFinal?: boolean;
  accepted?: boolean;
  rejectionReason?: string;
  transcriptLengthBefore?: number;
  transcriptLengthAfter?: number;
  errorCode?: string;
  resultIndex?: number;
  resultsCount?: number;
  finalCount?: number;
  interimCount?: number;
  segmentsCount: number;
  mediaRecorderState: string;
  audioChunksCount: number;
  detail?: string;
}

export interface UseSpeechRecognitionOptions {
  languageCode: string;
  tradeSlug?: string | null;
  checkpointKey?: string;
  initialText?: string;
  onBeforeStart?: () => void;
}

export const MAX_AUTO_RECOVERIES = 12;
const MEDIA_CHUNK_TIMESLICE_MS = 1000;

function getErrorBackoffMs(attempt: number): number {
  return Math.min(5000, Math.round(300 * Math.pow(1.6, Math.max(0, attempt - 1))));
}

function getSilenceRestartDelayMs(silenceCycle: number, isNoSpeech: boolean): number {
  if (!isNoSpeech && silenceCycle <= 1) {
    return 250;
  }
  const steps = [400, 800, 1500, 2500];
  return steps[Math.min(steps.length - 1, Math.max(0, silenceCycle - 1))];
}

function selectPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

export function useSpeechRecognition({
  languageCode,
  tradeSlug,
  checkpointKey,
  initialText = "",
  onBeforeStart,
}: UseSpeechRecognitionOptions) {
  const recognitionCtor = getSpeechRecognitionConstructor();
  const isSupported = Boolean(recognitionCtor);
  const locale = getLocaleForLanguage(languageCode);

  const initialCheckpoint = loadTranscriptCheckpoint(checkpointKey);

  const [status, setStatus] = useState<RecognitionStatus>(
    isSupported ? "idle" : "unsupported"
  );
  const [audioCaptureStatus, setAudioCaptureStatus] = useState<AudioCaptureStatus>("idle");
  const [audioChunksCount, setAudioChunksCount] = useState(0);
  const [audioBlobUrl, setAudioBlobUrl] = useState<string | null>(null);
  const [hasUntranscribedAudio, setHasUntranscribedAudio] = useState(false);

  const [permissionState, setPermissionState] = useState<MicPermissionState>(
    isSupported ? "unknown" : "unsupported"
  );
  const [segments, setSegments] = useState<TranscriptSegment[]>(
    () => initialCheckpoint?.segments ?? []
  );
  const [finalTranscript, setFinalTranscript] = useState(
    () => initialCheckpoint?.finalTranscript || initialText
  );
  const [originalRecognizedTranscript, setOriginalRecognizedTranscript] = useState(
    () => initialCheckpoint?.originalRecognizedTranscript || initialText
  );
  const [correctionHistory, setCorrectionHistory] = useState<TranscriptCorrectionEntry[]>([]);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [coordinationNotice, setCoordinationNotice] = useState<string | null>(null);
  const [poorQualityHint, setPoorQualityHint] = useState<string | null>(null);
  const [isSpeechActive, setIsSpeechActive] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(
    () => initialCheckpoint?.elapsedSeconds ?? 0
  );
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [recoveryCount, setRecoveryCount] = useState(0);
  const [recoveryState, setRecoveryState] = useState<RecoveryState>(
    isSupported ? "idle" : "unavailable"
  );
  const [grammarBiasApplied, setGrammarBiasApplied] = useState(false);
  const [diagnosticLogs, setDiagnosticLogs] = useState<SpeechDiagnosticEvent[]>([]);
  const [activeInstanceId, setActiveInstanceId] = useState(0);
  const [lastResultClassification, setLastResultClassification] = useState<
    "none" | "interim" | "final"
  >("none");
  const [acceptedResultsCount, setAcceptedResultsCount] = useState(0);
  const [rejectedResultsCount, setRejectedResultsCount] = useState(0);
  const [unfinalizedInterimWarning, setUnfinalizedInterimWarning] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const segmentsRef = useRef<TranscriptSegment[]>(initialCheckpoint?.segments ?? []);
  const finalTranscriptRef = useRef<string>(initialCheckpoint?.finalTranscript || initialText);
  const interimTranscriptRef = useRef<string>("");
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioMimeTypeRef = useRef<string>("audio/webm");
  const audioBlobUrlRef = useRef<string | null>(null);

  const processedFinalIndicesRef = useRef<Set<number>>(new Set());
  const sessionTokenRef = useRef(0);
  const instanceIdRef = useRef(0);
  const activeInstanceIdRef = useRef(0);
  const wantListeningRef = useRef(false);
  const pauseRequestedRef = useRef(false);
  const manualStopRef = useRef(false);
  const recoveryScheduledRef = useRef(false);
  const manualEditLockedRef = useRef(false);
  const endWaitersRef = useRef<Array<() => void>>([]);
  const statusRef = useRef<RecognitionStatus>(status);
  statusRef.current = status;

  const resolveEndWaiters = useCallback(() => {
    const waiters = endWaitersRef.current;
    if (waiters.length === 0) return;
    endWaitersRef.current = [];
    for (const resolve of waiters) {
      resolve();
    }
  }, []);

  const recoverTimerRef = useRef<number | null>(null);
  const activityTimerRef = useRef<number | null>(null);
  const durationTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const lastActivityAtRef = useRef<number>(Date.now());
  const confidencesRef = useRef<number[]>([]);
  const noSpeechCountRef = useRef(0);
  const silenceCycleRef = useRef(0);
  const errorRecoveriesRef = useRef(0);

  const logDiag = useCallback(
    (
      event: string,
      extra?: Partial<
        Omit<
          SpeechDiagnosticEvent,
          "timestamp" | "sessionId" | "instanceId" | "event" | "segmentsCount" | "mediaRecorderState" | "audioChunksCount"
        >
      > & { instanceId?: number }
    ) => {
      const entry: SpeechDiagnosticEvent = {
        timestamp: new Date().toISOString(),
        sessionId: sessionTokenRef.current,
        instanceId: extra?.instanceId ?? activeInstanceIdRef.current,
        event,
        rawText: extra?.rawText,
        isFinal: extra?.isFinal,
        accepted: extra?.accepted,
        rejectionReason: extra?.rejectionReason,
        transcriptLengthBefore: extra?.transcriptLengthBefore,
        transcriptLengthAfter: extra?.transcriptLengthAfter,
        errorCode: extra?.errorCode,
        resultIndex: extra?.resultIndex,
        resultsCount: extra?.resultsCount,
        finalCount: extra?.finalCount,
        interimCount: extra?.interimCount,
        segmentsCount: segmentsRef.current.length,
        mediaRecorderState: mediaRecorderRef.current?.state ?? "inactive",
        audioChunksCount: audioChunksRef.current.length,
        detail: extra?.detail,
      };
      setDiagnosticLogs((prev) => [...prev.slice(-119), entry]);
      if (typeof console !== "undefined" && typeof console.debug === "function") {
        console.debug("[KR-Speech]", entry);
      }
    },
    []
  );

  const clearTimers = useCallback(() => {
    if (recoverTimerRef.current !== null) {
      window.clearTimeout(recoverTimerRef.current);
      recoverTimerRef.current = null;
    }
    if (activityTimerRef.current !== null) {
      window.clearTimeout(activityTimerRef.current);
      activityTimerRef.current = null;
    }
    if (durationTimerRef.current !== null) {
      window.clearInterval(durationTimerRef.current);
      durationTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearInterval(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
  }, []);

  const revokeAudioUrl = useCallback(() => {
    if (audioBlobUrlRef.current && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(audioBlobUrlRef.current);
      } catch {
        // ignore revoke errors
      }
    }
    audioBlobUrlRef.current = null;
    setAudioBlobUrl(null);
  }, []);

  const releaseMediaStream = useCallback(() => {
    const stream = mediaStreamRef.current;
    mediaStreamRef.current = null;
    if (stream && typeof stream.getTracks === "function") {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore track stop errors
        }
      }
    }
  }, []);

  const stopMediaCapture = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        releaseMediaStream();
      }
    } else {
      releaseMediaStream();
    }
  }, [releaseMediaStream]);

  const startMediaCapture = useCallback(
    (stream: MediaStream) => {
      if (typeof MediaRecorder === "undefined") {
        setAudioCaptureStatus("unavailable");
        releaseMediaStream();
        return;
      }

      try {
        const mimeType = selectPreferredAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        audioMimeTypeRef.current = recorder.mimeType || mimeType || "audio/webm";
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            audioChunksRef.current.push(event.data);
            setAudioChunksCount(audioChunksRef.current.length);
            if (statusRef.current === "error" || statusRef.current === "unsupported") {
              setHasUntranscribedAudio(true);
            }
          }
        };

        recorder.onerror = () => {
          setAudioCaptureStatus("error");
        };

        recorder.onstop = () => {
          releaseMediaStream();
          if (audioChunksRef.current.length > 0 && typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
            revokeAudioUrl();
            const blob = new Blob(audioChunksRef.current, { type: audioMimeTypeRef.current });
            const url = URL.createObjectURL(blob);
            audioBlobUrlRef.current = url;
            setAudioBlobUrl(url);
          }
          setAudioCaptureStatus("stopped");
        };

        recorder.start(MEDIA_CHUNK_TIMESLICE_MS);
        setAudioCaptureStatus("capturing");
      } catch {
        setAudioCaptureStatus("error");
        releaseMediaStream();
      }
    },
    [releaseMediaStream, revokeAudioUrl]
  );

  const abortCurrentInstance = useCallback((): boolean => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    activeInstanceIdRef.current = 0;
    if (rec) {
      try {
        rec.abort();
      } catch {
        // ignore abort errors on already-ended instances
      }
      return true;
    }
    return false;
  }, []);

  const commitPendingInterimAsProvisional = useCallback(
    (reason: string, instanceIdOverride?: number): boolean => {
      const pending = interimTranscriptRef.current.trim();
      interimTranscriptRef.current = "";
      setInterimTranscript("");
      if (!pending) return false;
      if (!wantListeningRef.current && manualEditLockedRef.current) {
        return false;
      }

      const targetInstanceId = instanceIdOverride ?? activeInstanceIdRef.current;
      const nextSegs = appendProvisionalSegment(segmentsRef.current, pending, {
        locale,
        sessionToken: targetInstanceId,
      });

      if (nextSegs !== segmentsRef.current) {
        const lenBefore = finalTranscriptRef.current.length;
        segmentsRef.current = nextSegs;
        const joined = joinTranscriptSegments(nextSegs);
        finalTranscriptRef.current = joined;
        setSegments(nextSegs);
        setFinalTranscript(joined);
        setOriginalRecognizedTranscript(joined);
        setIsConfirmed(false);
        setUnfinalizedInterimWarning(
          `Recovered provisional speech (${reason}) — review wording before confirming: "${pending}"`
        );
        saveTranscriptCheckpoint(checkpointKey, {
          segments: nextSegs,
          finalTranscript: joined,
          originalRecognizedTranscript: joined,
          elapsedSeconds,
          savedAt: new Date().toISOString(),
        });
        logDiag("provisional_preserved", {
          instanceId: targetInstanceId,
          rawText: pending,
          isFinal: false,
          accepted: true,
          transcriptLengthBefore: lenBefore,
          transcriptLengthAfter: joined.length,
          detail: reason,
        });
        return true;
      }
      return false;
    },
    [checkpointKey, elapsedSeconds, locale, logDiag]
  );

  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((perm) => {
          setPermissionState(perm.state as MicPermissionState);
          perm.onchange = () => setPermissionState(perm.state as MicPermissionState);
        })
        .catch(() => {
          // Permissions API not supported for microphone in all browsers
        });
    }
  }, []);

  // Save transcript checkpoints during long interviews
  useEffect(() => {
    if (!checkpointKey) return;
    if (!finalTranscript && segments.length === 0) return;
    saveTranscriptCheckpoint(checkpointKey, {
      segments,
      finalTranscript,
      originalRecognizedTranscript,
      elapsedSeconds,
      savedAt: new Date().toISOString(),
    });
  }, [checkpointKey, elapsedSeconds, finalTranscript, originalRecognizedTranscript, segments]);

  // Reset active session safely if worker switches configured language while active
  useEffect(() => {
    if (
      status === "listening" ||
      status === "waiting_for_speech" ||
      status === "restarting" ||
      status === "paused"
    ) {
      wantListeningRef.current = false;
      pauseRequestedRef.current = false;
      manualStopRef.current = true;
      sessionTokenRef.current += 1;
      clearTimers();
      abortCurrentInstance();
      stopMediaCapture();
      setInterimTranscript("");
      setIsSpeechActive(false);
      statusRef.current = "stopped";
      setStatus("stopped");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  useEffect(() => {
    const isActivelyRecording =
      status === "listening" ||
      status === "waiting_for_speech" ||
      status === "restarting" ||
      audioCaptureStatus === "capturing";
    if (isActivelyRecording) {
      durationTimerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
      return () => {
        if (durationTimerRef.current !== null) {
          window.clearInterval(durationTimerRef.current);
          durationTimerRef.current = null;
        }
      };
    }
    return undefined;
  }, [audioCaptureStatus, status]);

  useEffect(() => {
    return () => {
      wantListeningRef.current = false;
      sessionTokenRef.current += 1;
      clearTimers();
      abortCurrentInstance();
      stopMediaCapture();
      revokeAudioUrl();
    };
  }, [abortCurrentInstance, clearTimers, revokeAudioUrl, stopMediaCapture]);

  const pulseSpeechActivity = useCallback(() => {
    setIsSpeechActive(true);
    if (activityTimerRef.current !== null) {
      window.clearTimeout(activityTimerRef.current);
    }
    activityTimerRef.current = window.setTimeout(() => {
      setIsSpeechActive(false);
    }, 1500);
  }, []);

  const scheduleRestart = useCallback(
    (
      token: number,
      reason: "no-speech" | "silence-end" | "network" | "aborted",
      launchFn: (tok: number, isRec: boolean) => void
    ) => {
      if (
        token !== sessionTokenRef.current ||
        !wantListeningRef.current ||
        pauseRequestedRef.current ||
        manualStopRef.current ||
        recoveryScheduledRef.current
      ) {
        return;
      }

      const isSilencePause = reason === "no-speech" || reason === "silence-end";

      if (isSilencePause) {
        recoveryScheduledRef.current = true;
        silenceCycleRef.current += 1;
        const delayMs = getSilenceRestartDelayMs(
          silenceCycleRef.current,
          reason === "no-speech"
        );
        statusRef.current = "waiting_for_speech";
        setStatus("waiting_for_speech");
        setRecoveryState("waiting");
        setRecoveryCount((prev) => prev + 1);
        setCoordinationNotice(
          `Waiting for speech in ${locale}. Audio recording remains active and prior transcript is preserved.`
        );
        logDiag("restart_scheduled", {
          detail: `reason=${reason}, delayMs=${delayMs}, silenceCycle=${silenceCycleRef.current}`,
        });

        recoverTimerRef.current = window.setTimeout(() => {
          recoveryScheduledRef.current = false;
          if (
            token === sessionTokenRef.current &&
            wantListeningRef.current &&
            !pauseRequestedRef.current &&
            !manualStopRef.current
          ) {
            logDiag("restart_executed", { detail: `reason=${reason}` });
            launchFn(token, true);
          }
        }, delayMs);
        return;
      }

      // Transient network / aborted error: bounded exponential backoff
      if (errorRecoveriesRef.current >= MAX_AUTO_RECOVERIES) {
        wantListeningRef.current = false;
        statusRef.current = "error";
        setRecoveryState("exhausted");
        setStatus("error");
        setInterimTranscript("");
        setIsSpeechActive(false);
        if (audioChunksRef.current.length > 0) {
          setHasUntranscribedAudio(true);
        }
        setErrorMessage(
          `Speech recognition disconnected repeatedly (${reason}). Audio capture remains preserved — please review and type any missing details below.`
        );
        return;
      }

      recoveryScheduledRef.current = true;
      errorRecoveriesRef.current += 1;
      const attempt = errorRecoveriesRef.current;
      const delayMs = getErrorBackoffMs(attempt);

      statusRef.current = "restarting";
      setStatus("restarting");
      setRecoveryCount(attempt);
      setRecoveryState("recovering");
      setCoordinationNotice(
        `Temporary recognition interruption (${reason}). Recovering listening in ${locale} (attempt ${attempt}/${MAX_AUTO_RECOVERIES})...`
      );
      logDiag("restart_scheduled", {
        errorCode: reason,
        detail: `attempt=${attempt}/${MAX_AUTO_RECOVERIES}, delayMs=${delayMs}`,
      });

      recoverTimerRef.current = window.setTimeout(() => {
        recoveryScheduledRef.current = false;
        if (
          token === sessionTokenRef.current &&
          wantListeningRef.current &&
          !pauseRequestedRef.current &&
          !manualStopRef.current
        ) {
          logDiag("restart_executed", { errorCode: reason, detail: `attempt=${attempt}` });
          launchFn(token, true);
        }
      }, delayMs);
    },
    [locale, logDiag]
  );

  const launchRecognitionSession = useCallback(
    (token: number, isRecovery = false) => {
      const Ctor = getSpeechRecognitionConstructor();
      if (!Ctor || token !== sessionTokenRef.current) return;

      const abortedPrevious = abortCurrentInstance();
      processedFinalIndicesRef.current = new Set();
      recoveryScheduledRef.current = false;
      instanceIdRef.current += 1;
      const currentInstanceId = instanceIdRef.current;
      activeInstanceIdRef.current = currentInstanceId;
      setActiveInstanceId(currentInstanceId);
      const instanceProcessedIndices = new Set<number>();

      const isStale = () =>
        token !== sessionTokenRef.current || currentInstanceId !== activeInstanceIdRef.current;

      const recognition = new Ctor();
      recognition.lang = locale;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
      const biased = applySpeechGrammarBias(
        recognition as unknown as { grammars?: unknown },
        tradeSlug
      );
      setGrammarBiasApplied(biased);

      recognition.onstart = () => {
        if (isStale()) return;
        lastActivityAtRef.current = Date.now();
        statusRef.current = "listening";
        setStatus("listening");
        logDiag("start", { instanceId: currentInstanceId, detail: `locale=${locale}, recovery=${isRecovery}` });
        if (isRecovery) {
          setRecoveryState("recovered");
          setCoordinationNotice(
            `Recovered recording session in ${locale}. Prior transcript text was preserved.`
          );
        } else {
          setRecoveryState("idle");
        }
      };

      recognition.onaudiostart = () => {
        if (isStale()) return;
        lastActivityAtRef.current = Date.now();
        logDiag("audiostart", { instanceId: currentInstanceId });
      };

      recognition.onsoundstart = () => {
        if (isStale()) return;
        lastActivityAtRef.current = Date.now();
        logDiag("soundstart", { instanceId: currentInstanceId });
      };

      recognition.onspeechstart = () => {
        if (isStale()) return;
        lastActivityAtRef.current = Date.now();
        silenceCycleRef.current = 0;
        pulseSpeechActivity();
        logDiag("speechstart", { instanceId: currentInstanceId });
      };

      recognition.onspeechend = () => {
        if (isStale()) return;
        setIsSpeechActive(false);
        logDiag("speechend", { instanceId: currentInstanceId });
      };

      recognition.onsoundend = () => {
        if (isStale()) return;
        logDiag("soundend", { instanceId: currentInstanceId });
      };

      recognition.onaudioend = () => {
        if (isStale()) return;
        logDiag("audioend", { instanceId: currentInstanceId });
      };

      recognition.onresult = (event) => {
        const lenBefore = finalTranscriptRef.current.length;
        if (isStale()) {
          setRejectedResultsCount((prev) => prev + 1);
          logDiag("result", {
            instanceId: currentInstanceId,
            resultIndex: event.resultIndex,
            resultsCount: event.results.length,
            accepted: false,
            rejectionReason: "stale_instance",
            transcriptLengthBefore: lenBefore,
            transcriptLengthAfter: lenBefore,
          });
          return;
        }
        if (!wantListeningRef.current && manualEditLockedRef.current) {
          setRejectedResultsCount((prev) => prev + 1);
          logDiag("result", {
            instanceId: currentInstanceId,
            resultIndex: event.resultIndex,
            resultsCount: event.results.length,
            accepted: false,
            rejectionReason: "manual_edit_locked",
            transcriptLengthBefore: lenBefore,
            transcriptLengthAfter: lenBefore,
          });
          return;
        }
        lastActivityAtRef.current = Date.now();
        pulseSpeechActivity();
        noSpeechCountRef.current = 0;
        silenceCycleRef.current = 0;
        errorRecoveriesRef.current = 0;

        let interim = "";
        let interimCount = 0;
        let lastRawText = "";
        let sawFinal = false;
        const finalizedBatch: Array<{ index: number; text: string; confidence?: number }> = [];

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          let chosenText = result?.[0]?.transcript ?? "";
          let chosenConfidence = result?.[0]?.confidence;

          if (!chosenText.trim() && result?.length > 1) {
            for (let altIdx = 1; altIdx < result.length; altIdx++) {
              const alt = result[altIdx];
              if (alt?.transcript?.trim()) {
                chosenText = alt.transcript;
                chosenConfidence = alt.confidence;
                break;
              }
            }
          }

          if (!chosenText.trim()) {
            if (result?.isFinal) {
              setRejectedResultsCount((prev) => prev + 1);
              logDiag("result", {
                instanceId: currentInstanceId,
                resultIndex: i,
                resultsCount: event.results.length,
                isFinal: true,
                accepted: false,
                rejectionReason: "empty_text",
                transcriptLengthBefore: lenBefore,
                transcriptLengthAfter: lenBefore,
              });
            }
            continue;
          }

          lastRawText = chosenText;

          if (result.isFinal) {
            sawFinal = true;
            if (
              !instanceProcessedIndices.has(i) &&
              !processedFinalIndicesRef.current.has(i)
            ) {
              instanceProcessedIndices.add(i);
              processedFinalIndicesRef.current.add(i);
              finalizedBatch.push({
                index: i,
                text: chosenText,
                confidence: chosenConfidence,
              });
              if (typeof chosenConfidence === "number" && chosenConfidence > 0) {
                confidencesRef.current.push(chosenConfidence);
              }
            } else {
              setRejectedResultsCount((prev) => prev + 1);
              logDiag("result", {
                instanceId: currentInstanceId,
                rawText: chosenText,
                isFinal: true,
                resultIndex: i,
                resultsCount: event.results.length,
                accepted: false,
                rejectionReason: "duplicate_result_index",
                transcriptLengthBefore: lenBefore,
                transcriptLengthAfter: lenBefore,
              });
            }
          } else {
            interimCount += 1;
            interim = `${interim} ${chosenText}`.trim();
          }
        }

        interimTranscriptRef.current = interim;
        setInterimTranscript(interim);
        if (sawFinal) {
          setLastResultClassification("final");
        } else if (interimCount > 0) {
          setLastResultClassification("interim");
        }

        let lenAfter = lenBefore;
        if (finalizedBatch.length > 0) {
          let nextSegs = segmentsRef.current;
          for (const item of finalizedBatch) {
            nextSegs = appendFinalSegment(nextSegs, item.text, {
              locale,
              sessionToken: currentInstanceId,
              resultIndex: item.index,
              confidence: item.confidence,
            });
          }
          segmentsRef.current = nextSegs;
          const joined = joinTranscriptSegments(nextSegs);
          finalTranscriptRef.current = joined;
          lenAfter = joined.length;
          setSegments(nextSegs);
          setFinalTranscript(joined);
          setOriginalRecognizedTranscript(joined);
          setUnfinalizedInterimWarning(null);
          setIsConfirmed(false);
          setAcceptedResultsCount((prev) => prev + finalizedBatch.length);
          saveTranscriptCheckpoint(checkpointKey, {
            segments: nextSegs,
            finalTranscript: joined,
            originalRecognizedTranscript: joined,
            elapsedSeconds,
            savedAt: new Date().toISOString(),
          });
          const hint = suggestsPoorRecognitionQuality(
            confidencesRef.current,
            noSpeechCountRef.current
          );
          if (hint) setPoorQualityHint(hint);
        }

        if (finalizedBatch.length > 0 || interimCount > 0) {
          logDiag("result", {
            instanceId: currentInstanceId,
            rawText: lastRawText,
            isFinal: finalizedBatch.length > 0,
            accepted: finalizedBatch.length > 0,
            rejectionReason: finalizedBatch.length > 0 ? undefined : "interim_not_committed",
            transcriptLengthBefore: lenBefore,
            transcriptLengthAfter: lenAfter,
            resultIndex: event.resultIndex,
            resultsCount: event.results.length,
            finalCount: finalizedBatch.length,
            interimCount,
          });
        }
      };

      recognition.onerror = (event) => {
        if (isStale()) return;
        const code = event.error;
        logDiag("error", { instanceId: currentInstanceId, errorCode: code });

        if (code === "not-allowed" || code === "service-not-allowed") {
          commitPendingInterimAsProvisional(`error:${code}`, currentInstanceId);
          setPermissionState("denied");
          wantListeningRef.current = false;
          statusRef.current = "error";
          setRecoveryState("unavailable");
          setStatus("error");
          setIsSpeechActive(false);
          setErrorMessage(mapSpeechRecognitionError(code, locale));
          return;
        }

        if (code === "audio-capture" || code === "language-not-supported") {
          commitPendingInterimAsProvisional(`error:${code}`, currentInstanceId);
          wantListeningRef.current = false;
          statusRef.current = "error";
          setRecoveryState("unavailable");
          setStatus("error");
          setIsSpeechActive(false);
          setErrorMessage(mapSpeechRecognitionError(code, locale));
          return;
        }

        if (code === "aborted") {
          commitPendingInterimAsProvisional("aborted", currentInstanceId);
          setIsSpeechActive(false);
          if (!wantListeningRef.current || pauseRequestedRef.current || manualStopRef.current) {
            const next = pauseRequestedRef.current ? "paused" : "stopped";
            statusRef.current = next;
            setStatus(next);
          } else {
            scheduleRestart(token, "aborted", launchRecognitionSession);
          }
          return;
        }

        if (code === "no-speech") {
          commitPendingInterimAsProvisional("no-speech", currentInstanceId);
          noSpeechCountRef.current += 1;
          const hint = suggestsPoorRecognitionQuality(
            confidencesRef.current,
            noSpeechCountRef.current
          );
          if (hint) setPoorQualityHint(hint);
          if (wantListeningRef.current) {
            scheduleRestart(token, "no-speech", launchRecognitionSession);
            return;
          }
        }

        if (code === "network" && wantListeningRef.current) {
          commitPendingInterimAsProvisional("network-error", currentInstanceId);
          if (audioChunksRef.current.length > 0) {
            setHasUntranscribedAudio(true);
          }
          scheduleRestart(token, "network", launchRecognitionSession);
          return;
        }

        commitPendingInterimAsProvisional(`error:${code ?? "unknown"}`, currentInstanceId);
        wantListeningRef.current = false;
        statusRef.current = "error";
        setRecoveryState("unavailable");
        setStatus("error");
        setIsSpeechActive(false);
        setErrorMessage(mapSpeechRecognitionError(code, locale));
      };

      recognition.onend = () => {
        if (isStale()) {
          resolveEndWaiters();
          return;
        }
        logDiag("end", { instanceId: currentInstanceId });
        commitPendingInterimAsProvisional("recognition-end", currentInstanceId);
        setIsSpeechActive(false);

        if (pauseRequestedRef.current) {
          statusRef.current = "paused";
          setStatus("paused");
          resolveEndWaiters();
          return;
        }

        if (manualStopRef.current) {
          const next = statusRef.current === "error" ? "error" : "stopped";
          statusRef.current = next;
          setStatus(next);
          resolveEndWaiters();
          return;
        }

        if (recoveryScheduledRef.current) {
          resolveEndWaiters();
          return;
        }

        if (wantListeningRef.current) {
          scheduleRestart(token, "silence-end", launchRecognitionSession);
          resolveEndWaiters();
          return;
        }

        const next = statusRef.current === "error" ? "error" : "stopped";
        statusRef.current = next;
        setStatus(next);
        resolveEndWaiters();
      };

      recognitionRef.current = recognition;
      const startNewInstance = () => {
        if (isStale()) return;
        try {
          recognition.start();
        } catch {
          if (wantListeningRef.current && errorRecoveriesRef.current < MAX_AUTO_RECOVERIES) {
            scheduleRestart(token, "aborted", launchRecognitionSession);
            return;
          }
          wantListeningRef.current = false;
          statusRef.current = "error";
          setRecoveryState("unavailable");
          setStatus("error");
          setErrorMessage(
            "Could not start microphone recognition (session conflict or unavailable audio). Audio capture or manual transcript fallback remains available."
          );
        }
      };

      if (abortedPrevious) {
        window.setTimeout(startNewInstance, 120);
      } else {
        startNewInstance();
      }
    },
    [abortCurrentInstance, commitPendingInterimAsProvisional, locale, logDiag, pulseSpeechActivity, scheduleRestart, tradeSlug]
  );

  // Silent-hang watchdog: if Chrome leaves recognition nominally "listening" for 12s
  // with zero audio/sound/speech/result events, proactively recycle the instance.
  useEffect(() => {
    if (status !== "listening") return undefined;
    watchdogTimerRef.current = window.setInterval(() => {
      if (
        statusRef.current === "listening" &&
        wantListeningRef.current &&
        !pauseRequestedRef.current &&
        !manualStopRef.current &&
        !recoveryScheduledRef.current &&
        Date.now() - lastActivityAtRef.current >= 12000
      ) {
        logDiag("watchdog_recycle", { detail: "12s in listening without sound/result activity" });
        commitPendingInterimAsProvisional("watchdog-recycle");
        scheduleRestart(sessionTokenRef.current, "silence-end", launchRecognitionSession);
      }
    }, 3000);
    return () => {
      if (watchdogTimerRef.current !== null) {
        window.clearInterval(watchdogTimerRef.current);
        watchdogTimerRef.current = null;
      }
    };
  }, [commitPendingInterimAsProvisional, launchRecognitionSession, logDiag, scheduleRestart, status]);

  const start = useCallback(async () => {
    if (
      status === "listening" ||
      status === "waiting_for_speech" ||
      status === "restarting" ||
      status === "requesting_permission"
    ) {
      return;
    }

    setErrorMessage(null);
    setCoordinationNotice(null);
    setPoorQualityHint(null);
    manualEditLockedRef.current = false;

    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      statusRef.current = "unsupported";
      setStatus("unsupported");
      setRecoveryState("unavailable");
      setErrorMessage(
        "Web Speech API speech recognition is not supported in this browser. Use the typed input fallback below."
      );
      return;
    }

    onBeforeStart?.();
    stopGlobalSpeechPlayback();
    setCoordinationNotice(
      `Microphone ready: stopped any active voice playback before listening in ${locale}.`
    );

    if (status !== "paused") {
      audioChunksRef.current = [];
      setAudioChunksCount(0);
      setHasUntranscribedAudio(false);
      revokeAudioUrl();
      setElapsedSeconds(0);
      errorRecoveriesRef.current = 0;
      silenceCycleRef.current = 0;
      setRecoveryCount(0);
      setRecoveryState("idle");
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      statusRef.current = "requesting_permission";
      setStatus("requesting_permission");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        setPermissionState("granted");
        startMediaCapture(stream);
      } catch {
        setPermissionState("denied");
        setAudioCaptureStatus("error");
        statusRef.current = "error";
        setStatus("error");
        setErrorMessage(
          "Microphone permission denied or microphone unavailable. Allow microphone access in browser settings or use typed text input."
        );
        return;
      }
    } else {
      setAudioCaptureStatus("unavailable");
    }

    confidencesRef.current = [];
    noSpeechCountRef.current = 0;
    wantListeningRef.current = true;
    pauseRequestedRef.current = false;
    manualStopRef.current = false;
    recoveryScheduledRef.current = false;

    sessionTokenRef.current += 1;
    launchRecognitionSession(sessionTokenRef.current, false);
  }, [
    launchRecognitionSession,
    locale,
    onBeforeStart,
    revokeAudioUrl,
    startMediaCapture,
    status,
  ]);

  const pause = useCallback(() => {
    if (
      status !== "listening" &&
      status !== "waiting_for_speech" &&
      status !== "restarting" &&
      audioCaptureStatus !== "capturing"
    ) {
      return;
    }
    wantListeningRef.current = false;
    pauseRequestedRef.current = true;
    manualStopRef.current = false;
    recoveryScheduledRef.current = false;
    clearTimers();

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "recording") {
      try {
        recorder.pause();
        setAudioCaptureStatus("paused");
      } catch {
        // ignore pause if unsupported
      }
    }

    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore if already stopped
      }
    }
    commitPendingInterimAsProvisional("user-pause");
    setIsSpeechActive(false);
    statusRef.current = "paused";
    setStatus("paused");
  }, [audioCaptureStatus, clearTimers, commitPendingInterimAsProvisional, status]);

  const resume = useCallback(async () => {
    if (status !== "paused") return;
    setErrorMessage(null);

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === "paused") {
      try {
        recorder.resume();
        setAudioCaptureStatus("capturing");
      } catch {
        // ignore resume error
      }
      wantListeningRef.current = true;
      pauseRequestedRef.current = false;
      manualStopRef.current = false;
      recoveryScheduledRef.current = false;
      manualEditLockedRef.current = false;
      silenceCycleRef.current = 0;
      sessionTokenRef.current += 1;
      launchRecognitionSession(sessionTokenRef.current, false);
      return;
    }

    await start();
  }, [launchRecognitionSession, start, status]);

  const stop = useCallback(() => {
    wantListeningRef.current = false;
    pauseRequestedRef.current = false;
    manualStopRef.current = true;
    recoveryScheduledRef.current = false;
    statusRef.current = "stopping";
    setStatus("stopping");
    clearTimers();
    stopMediaCapture();

    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore stop when already ended
      }
    }
    commitPendingInterimAsProvisional("user-stop");
    setIsSpeechActive(false);
    statusRef.current = "stopped";
    setStatus((prev) =>
      prev === "listening" ||
      prev === "waiting_for_speech" ||
      prev === "restarting" ||
      prev === "stopping" ||
      prev === "paused"
        ? "stopped"
        : prev
    );
  }, [clearTimers, commitPendingInterimAsProvisional, stopMediaCapture]);

  const updateTranscript = useCallback(
    (nextText: string) => {
      if (!wantListeningRef.current) {
        manualEditLockedRef.current = true;
      }
      finalTranscriptRef.current = nextText;
      const nextSegs: TranscriptSegment[] = nextText.trim()
        ? [
            {
              id: `manual-${Date.now()}`,
              text: nextText,
              locale,
              timestamp: new Date().toISOString(),
              sessionToken: activeInstanceIdRef.current,
              resultIndex: -1,
              source: "manual",
              needsReview: false,
            },
          ]
        : [];
      segmentsRef.current = nextSegs;
      setSegments(nextSegs);
      saveTranscriptCheckpoint(checkpointKey, {
        segments: nextSegs,
        finalTranscript: nextText,
        originalRecognizedTranscript: originalRecognizedTranscript || nextText,
        elapsedSeconds,
        savedAt: new Date().toISOString(),
      });
      setFinalTranscript((prev) => {
        if (prev !== nextText && originalRecognizedTranscript.trim()) {
          setCorrectionHistory((hist) => [
            ...hist.slice(-9),
            {
              originalText: originalRecognizedTranscript,
              correctedText: nextText,
              timestamp: new Date().toISOString(),
            },
          ]);
        }
        return nextText;
      });
      setIsConfirmed(false);
    },
    [checkpointKey, elapsedSeconds, locale, originalRecognizedTranscript]
  );

  const getLatestTranscript = useCallback(() => finalTranscriptRef.current, []);

  const finalizeTranscript = useCallback(
    async (timeoutMs = 150): Promise<string> => {
      const curStatus = statusRef.current;
      const wasActive =
        wantListeningRef.current ||
        curStatus === "listening" ||
        curStatus === "waiting_for_speech" ||
        curStatus === "restarting" ||
        curStatus === "stopping" ||
        curStatus === "paused";

      if (wasActive) {
        const hasLiveRec =
          Boolean(recognitionRef.current) &&
          (curStatus === "listening" ||
            curStatus === "waiting_for_speech" ||
            curStatus === "restarting");
        const settlePromise = hasLiveRec
          ? new Promise<void>((resolve) => {
              let settled = false;
              const done = () => {
                if (settled) return;
                settled = true;
                resolve();
              };
              endWaitersRef.current.push(done);
              window.setTimeout(done, timeoutMs);
            })
          : Promise.resolve();

        stop();
        await settlePromise;
      }

      commitPendingInterimAsProvisional("finalize-transcript");
      if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) {
        console.debug("[KR-Speech] finalizeTranscript", {
          instanceId: activeInstanceIdRef.current,
          segmentIds: segmentsRef.current.map((s) => s.id),
          finalCount: segmentsRef.current.filter((s) => s.source === "final").length,
          provisionalCount: segmentsRef.current.filter((s) => s.source === "provisional").length,
          transcriptLength: finalTranscriptRef.current.length,
        });
      }
      return finalTranscriptRef.current;
    },
    [commitPendingInterimAsProvisional, stop]
  );

  const clearTranscript = useCallback(() => {
    wantListeningRef.current = false;
    pauseRequestedRef.current = false;
    manualStopRef.current = true;
    recoveryScheduledRef.current = false;
    manualEditLockedRef.current = false;
    resolveEndWaiters();
    sessionTokenRef.current += 1;
    clearTimers();
    abortCurrentInstance();
    stopMediaCapture();
    revokeAudioUrl();
    audioChunksRef.current = [];
    processedFinalIndicesRef.current = new Set();
    confidencesRef.current = [];
    noSpeechCountRef.current = 0;
    silenceCycleRef.current = 0;
    errorRecoveriesRef.current = 0;
    clearTranscriptCheckpoint(checkpointKey);

    segmentsRef.current = [];
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    setSegments([]);
    setAudioChunksCount(0);
    setAudioCaptureStatus("idle");
    setHasUntranscribedAudio(false);
    setFinalTranscript("");
    setOriginalRecognizedTranscript("");
    setCorrectionHistory([]);
    setInterimTranscript("");
    setUnfinalizedInterimWarning(null);
    setActiveInstanceId(0);
    setLastResultClassification("none");
    setAcceptedResultsCount(0);
    setRejectedResultsCount(0);
    setErrorMessage(null);
    setPoorQualityHint(null);
    setCoordinationNotice(null);
    setElapsedSeconds(0);
    setRecoveryCount(0);
    setRecoveryState(isSupported ? "idle" : "unavailable");
    setDiagnosticLogs([]);
    setIsSpeechActive(false);
    setIsConfirmed(false);
    const next = isSupported ? "idle" : "unsupported";
    statusRef.current = next;
    setStatus(next);
  }, [abortCurrentInstance, checkpointKey, clearTimers, isSupported, revokeAudioUrl, stopMediaCapture]);

  return {
    isSupported,
    locale,
    status,
    audioCaptureStatus,
    audioChunksCount,
    audioBlobUrl,
    hasUntranscribedAudio,
    permissionState,
    segments,
    finalizedSegmentsCount: segments.filter((s) => s.source === "final").length,
    provisionalSegmentsCount: segments.filter((s) => s.source === "provisional").length,
    hasProvisionalSpeech: segments.some((s) => s.source === "provisional"),
    finalTranscript,
    wordCount: countTranscriptWords(finalTranscript),
    originalRecognizedTranscript,
    correctionHistory,
    interimTranscript,
    errorMessage,
    coordinationNotice,
    poorQualityHint,
    isSpeechActive,
    elapsedSeconds,
    formattedDuration: formatRecordingDuration(elapsedSeconds),
    recoveryCount,
    maxAutoRecoveries: MAX_AUTO_RECOVERIES,
    recoveryState,
    grammarBiasApplied,
    diagnosticLogs,
    activeInstanceId,
    lastResultClassification,
    acceptedResultsCount,
    rejectedResultsCount,
    unfinalizedInterimWarning,
    isConfirmed,
    setIsConfirmed,
    start,
    pause,
    resume,
    stop,
    updateTranscript,
    getLatestTranscript,
    finalizeTranscript,
    clearTranscript,
  };
}
