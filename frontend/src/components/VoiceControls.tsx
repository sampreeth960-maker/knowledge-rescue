import { useId } from "react";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import {
  getLanguageLabelForLocale,
  VOICE_PERSONALITIES,
} from "../utils/voiceEngine";

interface SpeechRecognitionPanelProps {
  title?: string;
  recognition: ReturnType<typeof useSpeechRecognition>;
  placeholder?: string;
  confirmLabel?: string;
  onConfirmText?: (confirmedText: string) => void;
  showConfirmCheckbox?: boolean;
}

export function SpeechRecognitionPanel({
  title = "Microphone Speech Capture & Transcript",
  recognition,
  placeholder = "Speak into your microphone or type directly as fallback...",
  confirmLabel = "Confirm Transcript",
  onConfirmText,
  showConfirmCheckbox = true,
}: SpeechRecognitionPanelProps) {
  const inputId = useId();
  const isListening = recognition.status === "listening";

  return (
    <div className="space-y-3 rounded-xl border border-[#E7E5DF] bg-[#F7F6F2] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-heading text-sm font-bold text-[#172536]">{title}</h3>
          <p className="text-xs text-[#777B80]">
            Locale: <code>{recognition.locale}</code> · Mic permission:{" "}
            <span className="font-semibold text-[#172536]">{recognition.permissionState}</span> ·
            Status: <span className="font-semibold text-[#172536]">{recognition.status}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!recognition.isSupported || isListening || recognition.status === "requesting_permission"}
            onClick={() => void recognition.start()}
            className="rounded-lg bg-[#172536] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#172536]/90 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {recognition.status === "requesting_permission"
              ? "Requesting Mic..."
              : "Start Microphone"}
          </button>
          <button
            type="button"
            disabled={!isListening}
            onClick={recognition.stop}
            className="rounded-lg border border-[#416B8A] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#416B8A] hover:bg-[#416B8A]/10 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Stop Microphone
          </button>
        </div>
      </div>

      {!recognition.isSupported && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          Browser speech recognition (Web Speech API) is not supported in this browser. Typed input
          fallback below works identically and saves directly to the backend.
        </div>
      )}

      {recognition.coordinationNotice && (
        <div role="status" className="rounded-lg border border-[#416B8A]/30 bg-white px-3 py-2 text-xs text-[#416B8A]">
          {recognition.coordinationNotice}
        </div>
      )}

      {recognition.errorMessage && (
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900">
          {recognition.errorMessage}
        </div>
      )}

      {recognition.interimTranscript && (
        <div
          aria-live="polite"
          className="rounded-lg border border-dashed border-[#416B8A] bg-white px-3 py-2 text-xs text-[#416B8A]"
        >
          <strong>Live recognition:</strong> {recognition.interimTranscript}
        </div>
      )}

      <div>
        <label htmlFor={inputId} className="block text-xs font-semibold text-[#172536]">
          {title} — Captured / Typed Transcript (Editable)
        </label>
        <textarea
          id={inputId}
          rows={3}
          value={recognition.finalTranscript}
          onChange={(e) => recognition.updateTranscript(e.target.value)}
          placeholder={placeholder}
          className={`mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm ${
            recognition.locale === "te-IN" ? "telugu-text" : ""
          }`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {showConfirmCheckbox ? (
          <label className="flex items-center gap-2 text-xs font-medium text-[#172536]">
            <input
              type="checkbox"
              checked={recognition.isConfirmed}
              onChange={(e) => {
                recognition.setIsConfirmed(e.target.checked);
                if (e.target.checked && onConfirmText) {
                  onConfirmText(recognition.finalTranscript);
                }
              }}
              className="h-4 w-4 rounded border-[#E7E5DF]"
            />
            <span>{confirmLabel}</span>
          </label>
        ) : (
          <span className="text-xs text-[#777B80]">
            Duplicate final segments are automatically filtered.
          </span>
        )}

        <div className="flex gap-2">
          {!showConfirmCheckbox && onConfirmText && (
            <button
              type="button"
              disabled={!recognition.finalTranscript.trim()}
              onClick={() => {
                recognition.setIsConfirmed(true);
                onConfirmText(recognition.finalTranscript.trim());
              }}
              className="rounded-lg bg-[#416B8A] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
            >
              {confirmLabel}
            </button>
          )}
          <button
            type="button"
            disabled={!recognition.finalTranscript}
            onClick={recognition.clearTranscript}
            className="rounded-lg border border-[#E7E5DF] bg-white px-3 py-1.5 text-xs font-semibold text-[#777B80] hover:text-[#172536] disabled:opacity-45"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}

interface SpeechSynthesisControlsProps {
  personality: "master" | "apprentice";
  synthesis: ReturnType<typeof useSpeechSynthesis>;
  textToSpeak: string;
  speakLabel?: string;
}

export function SpeechSynthesisControls({
  personality,
  synthesis,
  textToSpeak,
  speakLabel = "Speak",
}: SpeechSynthesisControlsProps) {
  const profile = VOICE_PERSONALITIES[personality];

  return (
    <div className="space-y-2.5 rounded-xl border border-[#E7E5DF] bg-[#F7F6F2] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs">
          <span className="font-semibold text-[#172536]">
            {profile.label} Voice ({profile.traits.join(", ")})
          </span>
          <span className="ml-2 text-[#777B80]">
            Locale: <code>{synthesis.locale}</code> ·{" "}
            {synthesis.hasVoiceForLocale
              ? `Voice: ${synthesis.matchingVoice?.name}`
              : "No matching device voice detected"}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={!synthesis.supported || !textToSpeak.trim()}
            onClick={() => synthesis.speak(textToSpeak)}
            className="rounded-lg bg-[#172536] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-45"
          >
            {speakLabel}
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || synthesis.status !== "speaking"}
            onClick={synthesis.pause}
            className="rounded-lg border border-[#E7E5DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#172536] disabled:opacity-45"
          >
            Pause
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || synthesis.status !== "paused"}
            onClick={synthesis.resume}
            className="rounded-lg border border-[#E7E5DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#172536] disabled:opacity-45"
          >
            Resume
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || (synthesis.status !== "speaking" && synthesis.status !== "paused")}
            onClick={synthesis.stop}
            className="rounded-lg border border-[#E7E5DF] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#172536] disabled:opacity-45"
          >
            Stop
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || !synthesis.lastSpokenText}
            onClick={synthesis.replay}
            className="rounded-lg border border-[#416B8A] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#416B8A] disabled:opacity-45"
          >
            Replay
          </button>
        </div>
      </div>

      {!synthesis.supported && (
        <p role="status" className="text-xs text-amber-900">
          Browser SpeechSynthesis API is unavailable in this environment.
        </p>
      )}

      {synthesis.supported && !synthesis.hasVoiceForLocale && synthesis.voices.length > 0 && (
        <p role="status" className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950">
          Missing voice: no {getLanguageLabelForLocale(synthesis.locale)} voice is installed on
          this device. Text display remains active and will not silently switch to English.
        </p>
      )}

      {synthesis.statusMessage && (
        <p
          role="status"
          className={`text-xs ${
            synthesis.status === "missing_voice" || synthesis.status === "error"
              ? "font-medium text-amber-900"
              : "text-[#416B8A]"
          }`}
        >
          {synthesis.statusMessage}
        </p>
      )}
    </div>
  );
}
