import { useCallback, useEffect, useState } from "react";
import {
  findVoiceForLocale,
  getAvailableDeviceVoices,
  getLanguageLabelForLocale,
  getLocaleForLanguage,
  isSpeechSynthesisSupported,
  stopGlobalSpeechPlayback,
} from "../utils/voiceEngine";

export type PlaybackStatus =
  | "idle"
  | "speaking"
  | "paused"
  | "missing_voice"
  | "unsupported"
  | "error";

export interface UseSpeechSynthesisOptions {
  languageCode: string;
  rate: number;
  pitch: number;
  preferredVoiceURI?: string;
}

export function useSpeechSynthesis({
  languageCode,
  rate,
  pitch,
  preferredVoiceURI,
}: UseSpeechSynthesisOptions) {
  const supported = isSpeechSynthesisSupported();
  const locale = getLocaleForLanguage(languageCode);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getAvailableDeviceVoices()
  );
  const [status, setStatus] = useState<PlaybackStatus>(
    supported ? "idle" : "unsupported"
  );
  const [lastSpokenText, setLastSpokenText] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const refreshVoices = useCallback(() => {
    setVoices(getAvailableDeviceVoices());
  }, []);

  useEffect(() => {
    if (!supported) return;
    refreshVoices();
    const synth = window.speechSynthesis;
    synth?.addEventListener?.("voiceschanged", refreshVoices);
    return () => {
      synth?.removeEventListener?.("voiceschanged", refreshVoices);
    };
  }, [supported, refreshVoices]);

  const matchingVoice = findVoiceForLocale(voices, locale, preferredVoiceURI);
  const hasVoiceForLocale = Boolean(matchingVoice);

  const stop = useCallback(() => {
    stopGlobalSpeechPlayback();
    setStatus(supported ? "idle" : "unsupported");
  }, [supported]);

  const speak = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setLastSpokenText(cleaned);

      if (!supported) {
        setStatus("unsupported");
        setStatusMessage("Speech synthesis is unavailable in this browser.");
        return;
      }

      const currentVoices = getAvailableDeviceVoices();
      if (currentVoices.length > 0 && currentVoices.length !== voices.length) {
        setVoices(currentVoices);
      }
      const chosenVoice = findVoiceForLocale(currentVoices, locale, preferredVoiceURI);

      // Strictly do NOT silently fall back to English if requested language voice is missing
      if (!chosenVoice && currentVoices.length > 0) {
        stopGlobalSpeechPlayback();
        setStatus("missing_voice");
        setStatusMessage(
          `No ${getLanguageLabelForLocale(locale)} voice is installed on this browser/device. Playback was stopped rather than silently switching to English.`
        );
        return;
      }

      try {
        stopGlobalSpeechPlayback();
        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.lang = locale;
        utterance.rate = rate;
        utterance.pitch = pitch;
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }
        utterance.onstart = () => {
          setStatus("speaking");
          setStatusMessage(
            chosenVoice
              ? `Speaking (${chosenVoice.name} · ${rate.toFixed(2)}x)`
              : `Speaking in ${locale} (${rate.toFixed(2)}x)`
          );
        };
        utterance.onpause = () => setStatus("paused");
        utterance.onresume = () => setStatus("speaking");
        utterance.onend = () => {
          setStatus("idle");
        };
        utterance.onerror = () => {
          setStatus("error");
          setStatusMessage("Speech playback encountered a browser audio error.");
        };

        window.speechSynthesis.speak(utterance);
        // Set immediate speaking state for environments where onstart fires asynchronously
        setStatus("speaking");
        setStatusMessage(
          chosenVoice
            ? `Speaking with ${chosenVoice.name} (${locale}, ${rate.toFixed(2)}x)`
            : `Speaking ${locale} (${rate.toFixed(2)}x)`
        );
      } catch {
        setStatus("error");
        setStatusMessage("Unable to play audio through browser speech synthesis.");
      }
    },
    [supported, voices.length, locale, preferredVoiceURI, rate, pitch]
  );

  const pause = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.pause();
      setStatus("paused");
      setStatusMessage("Playback paused.");
    } catch {
      // ignore
    }
  }, [supported]);

  const resume = useCallback(() => {
    if (!supported) return;
    try {
      window.speechSynthesis.resume();
      setStatus("speaking");
      setStatusMessage("Playback resumed.");
    } catch {
      // ignore
    }
  }, [supported]);

  const replay = useCallback(() => {
    if (lastSpokenText) {
      speak(lastSpokenText);
    }
  }, [lastSpokenText, speak]);

  return {
    supported,
    locale,
    voices,
    matchingVoice,
    hasVoiceForLocale,
    status,
    statusMessage,
    lastSpokenText,
    speak,
    pause,
    resume,
    stop,
    replay,
  };
}
