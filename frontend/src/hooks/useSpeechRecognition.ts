import { useCallback, useEffect, useRef, useState } from "react";
import {
  getLocaleForLanguage,
  getSpeechRecognitionConstructor,
  mapSpeechRecognitionError,
  mergeTranscriptSegment,
  SpeechRecognitionLike,
  stopGlobalSpeechPlayback,
} from "../utils/voiceEngine";

export type RecognitionStatus =
  | "idle"
  | "requesting_permission"
  | "listening"
  | "stopped"
  | "unsupported"
  | "error";

export type MicPermissionState = "unknown" | "granted" | "denied" | "prompt" | "unsupported";

export interface UseSpeechRecognitionOptions {
  languageCode: string;
  initialText?: string;
  onBeforeStart?: () => void;
}

export function useSpeechRecognition({
  languageCode,
  initialText = "",
  onBeforeStart,
}: UseSpeechRecognitionOptions) {
  const recognitionCtor = getSpeechRecognitionConstructor();
  const isSupported = Boolean(recognitionCtor);
  const locale = getLocaleForLanguage(languageCode);

  const [status, setStatus] = useState<RecognitionStatus>(
    isSupported ? "idle" : "unsupported"
  );
  const [permissionState, setPermissionState] = useState<MicPermissionState>(
    isSupported ? "unknown" : "unsupported"
  );
  const [finalTranscript, setFinalTranscript] = useState(initialText);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [coordinationNotice, setCoordinationNotice] = useState<string | null>(null);
  const [isConfirmed, setIsConfirmed] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const processedFinalIndicesRef = useRef<Set<number>>(new Set());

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

  const stop = useCallback(() => {
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        // ignore stop when already ended
      }
    }
    setInterimTranscript("");
    setStatus((prev) => (prev === "listening" ? "stopped" : prev));
  }, []);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup abort errors
        }
      }
    };
  }, []);

  const start = useCallback(async () => {
    setErrorMessage(null);
    setCoordinationNotice(null);

    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setStatus("unsupported");
      setErrorMessage(
        "Web Speech API speech recognition is not supported in this browser. Use the typed input fallback below."
      );
      return;
    }

    // Coordinate microphone and playback: always stop active TTS first
    onBeforeStart?.();
    stopGlobalSpeechPlayback();
    setCoordinationNotice(
      `Microphone coordinated: stopped any active voice playback before listening in ${locale}.`
    );

    // Check/request microphone permission when MediaDevices is present
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      setStatus("requesting_permission");
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        for (const track of stream.getTracks()) {
          track.stop();
        }
        setPermissionState("granted");
      } catch {
        setPermissionState("denied");
        setStatus("error");
        setErrorMessage(
          "Microphone permission denied or no microphone available. Allow microphone access in browser settings or use typed text input."
        );
        return;
      }
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    processedFinalIndicesRef.current = new Set();
    const recognition = new Ctor();
    recognition.lang = locale;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setStatus("listening");
    };

    recognition.onresult = (event) => {
      let interim = "";
      const newFinals: string[] = [];

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const spokenText = result?.[0]?.transcript ?? "";
        if (!spokenText.trim()) continue;

        if (result.isFinal) {
          if (!processedFinalIndicesRef.current.has(i)) {
            processedFinalIndicesRef.current.add(i);
            newFinals.push(spokenText);
          }
        } else {
          interim = `${interim} ${spokenText}`.trim();
        }
      }

      setInterimTranscript(interim);
      if (newFinals.length > 0) {
        setFinalTranscript((prev) => {
          let merged = prev;
          for (const segment of newFinals) {
            merged = mergeTranscriptSegment(merged, segment);
          }
          return merged;
        });
        setIsConfirmed(false);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setPermissionState("denied");
      }
      if (event.error === "aborted") {
        setStatus("stopped");
        return;
      }
      setStatus("error");
      setInterimTranscript("");
      setErrorMessage(mapSpeechRecognitionError(event.error));
    };

    recognition.onend = () => {
      setInterimTranscript("");
      setStatus((prev) => (prev === "error" ? "error" : "stopped"));
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setStatus("error");
      setErrorMessage("Could not start microphone recognition. Use typed input fallback.");
    }
  }, [locale, onBeforeStart]);

  const updateTranscript = useCallback((nextText: string) => {
    setFinalTranscript(nextText);
    setIsConfirmed(false);
  }, []);

  const clearTranscript = useCallback(() => {
    setFinalTranscript("");
    setInterimTranscript("");
    setIsConfirmed(false);
  }, []);

  return {
    isSupported,
    locale,
    status,
    permissionState,
    finalTranscript,
    interimTranscript,
    errorMessage,
    coordinationNotice,
    isConfirmed,
    setIsConfirmed,
    start,
    stop,
    updateTranscript,
    clearTranscript,
  };
}
