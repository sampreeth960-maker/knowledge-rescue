import { useId, useState } from "react";
import { useSpeechRecognition } from "../hooks/useSpeechRecognition";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import {
  applyVocabularySuggestion,
  findTradeVocabularySuggestions,
  getTradeVocabularyTerms,
} from "../utils/tradeVocabulary";
import {
  getLanguageLabelForLocale,
  VOICE_PERSONALITIES,
} from "../utils/voiceEngine";

interface SpeechRecognitionPanelProps {
  title?: string;
  recognition: ReturnType<typeof useSpeechRecognition>;
  tradeSlug?: string | null;
  placeholder?: string;
  confirmLabel?: string;
  onConfirmText?: (confirmedText: string) => void;
  showConfirmCheckbox?: boolean;
}

export function SpeechRecognitionPanel({
  title = "Microphone Speech Capture & Transcript",
  recognition,
  tradeSlug,
  placeholder = "Speak into your microphone or type directly as fallback...",
  confirmLabel = "Confirm Transcript",
  onConfirmText,
  showConfirmCheckbox = true,
}: SpeechRecognitionPanelProps) {
  const inputId = useId();
  const [isEditing, setIsEditing] = useState(true);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const isListening = recognition.status === "listening";
  const isWaitingForSpeech = recognition.status === "waiting_for_speech";
  const isRestarting = recognition.status === "restarting";
  const isRecognitionActive = isListening || isWaitingForSpeech || isRestarting;
  const isPaused = recognition.status === "paused";
  const isRequesting = recognition.status === "requesting_permission";
  const isAudioCapturing = recognition.audioCaptureStatus === "capturing";
  const isAudioPaused = recognition.audioCaptureStatus === "paused";

  const vocabSuggestions = findTradeVocabularySuggestions(
    recognition.finalTranscript,
    tradeSlug
  );
  const tradeTerms = getTradeVocabularyTerms(tradeSlug);

  const hasEditedRecognizedText =
    Boolean(recognition.originalRecognizedTranscript.trim()) &&
    recognition.originalRecognizedTranscript.trim() !== recognition.finalTranscript.trim();

  const statusBadgeText =
    isRestarting
      ? `Speech Recognition: Reconnecting (${recognition.recoveryCount}/${recognition.maxAutoRecoveries})`
      : isWaitingForSpeech
        ? "Speech Recognition: Waiting for Speech"
        : isListening
          ? recognition.isSpeechActive
            ? "Speech Recognition: Listening (Speech Detected)"
            : "Speech Recognition: Listening"
          : isPaused
            ? "Speech Recognition: Paused"
            : recognition.status === "stopping"
              ? "Speech Recognition: Stopping"
              : recognition.status === "error"
                ? "Speech Recognition: Disconnected"
                : recognition.status === "stopped"
                  ? recognition.finalTranscript.trim()
                    ? "Speech Recognition: Stopped · Transcript Ready"
                    : "Speech Recognition: Stopped · No Speech Captured"
                  : `Speech Recognition: ${recognition.status}`;

  const audioBadgeText =
    recognition.audioCaptureStatus === "capturing"
      ? `Audio Recording: Active (${recognition.audioChunksCount} chunks)`
      : recognition.audioCaptureStatus === "paused"
        ? "Audio Recording: Paused"
        : recognition.audioCaptureStatus === "stopped"
          ? recognition.audioChunksCount > 0
            ? `Audio Recording: Stopped (${recognition.audioChunksCount} chunks preserved)`
            : "Audio Recording: Stopped"
          : recognition.audioCaptureStatus === "unavailable"
            ? "Audio Recording: Unavailable"
            : recognition.audioCaptureStatus === "error"
              ? "Audio Recording: Error"
              : "Audio Recording: Idle";

  return (
    <div className="kr-paper-soft space-y-3.5 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                isListening
                  ? recognition.isSpeechActive
                    ? "animate-pulse bg-[#2f7d57]"
                    : "animate-pulse bg-[#8c7b33]"
                  : isPaused
                    ? "bg-[#8c7b33]"
                    : "bg-[#0f3238]"
              }`}
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold tracking-tight text-[#10292d]">{title}</h3>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                recognition.recoveryState === "recovering"
                  ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                  : isListening
                    ? "bg-[#2f7d57]/15 text-[#2f7d57]"
                    : isPaused
                      ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                      : "bg-white text-[#66726f]"
              }`}
            >
              {statusBadgeText}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                isAudioCapturing
                  ? "bg-[#0f3238] text-white"
                  : isAudioPaused
                    ? "bg-[#8c7b33]/15 text-[#8c7b33]"
                    : "border border-[#e2e0d6] bg-white text-[#66726f]"
              }`}
            >
              {audioBadgeText}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#66726f]">
            <span>
              Language: <code>{recognition.locale}</code> ({getLanguageLabelForLocale(recognition.locale)})
            </span>
            <span>·</span>
            <span>
              Mic permission: <span className="font-medium text-[#10292d]">{recognition.permissionState}</span>
            </span>
            <span>·</span>
            <span>
              Duration: <span className="kr-tabular font-mono font-medium text-[#10292d]">{recognition.formattedDuration}</span>
            </span>
            <span>·</span>
            <span>
              Words: <span className="kr-tabular font-medium text-[#10292d]">{recognition.wordCount}</span>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!isPaused ? (
            <button
              type="button"
              disabled={!recognition.isSupported || isRecognitionActive || isRequesting}
              onClick={() => void recognition.start()}
              className="kr-btn kr-btn-dark !min-h-[36px] !px-4 text-xs"
            >
              {isRequesting ? "Requesting Mic..." : "Start Recording"}
            </button>
          ) : (
            <button
              type="button"
              disabled={!recognition.isSupported}
              onClick={() => void recognition.resume()}
              className="kr-btn kr-btn-dark !min-h-[36px] !px-4 text-xs"
            >
              Resume Recording
            </button>
          )}
          <button
            type="button"
            disabled={!isRecognitionActive && !isAudioCapturing}
            onClick={recognition.pause}
            className="kr-btn kr-btn-lilac !min-h-[36px] !px-3.5 text-xs"
          >
            Pause Recording
          </button>
          <button
            type="button"
            disabled={!isRecognitionActive && !isPaused && !isAudioCapturing && !isAudioPaused}
            onClick={recognition.stop}
            className="kr-btn kr-btn-ghost !min-h-[36px] !px-4 text-xs"
          >
            Stop Recording
          </button>
        </div>
      </div>

      {!recognition.isSupported && (
        <div
          role="status"
          className="rounded-xl border border-[#8c7b33]/35 bg-[#fcfaf2] p-3 text-xs text-[#10292d]"
        >
          Browser speech recognition (Web Speech API) is not supported in this browser. Typed input
          fallback below works identically and saves directly to the backend.
        </div>
      )}

      {recognition.permissionState === "denied" && (
        <div
          role="status"
          className="rounded-xl border border-[#8c7b33]/40 bg-[#fcfaf2] p-3 text-xs text-[#10292d]"
        >
          <strong>Microphone Access Needed:</strong> Click the camera/microphone icon in your browser
          address bar and choose <em>Allow</em>, then click <strong>Start Recording</strong> again—or
          type directly below.
        </div>
      )}

      {recognition.coordinationNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#e2e0d6] bg-white px-3.5 py-2 text-xs text-[#0f3238]"
        >
          {recognition.coordinationNotice}
        </div>
      )}

      {recognition.poorQualityHint && (
        <div
          role="status"
          className="rounded-xl border border-[#8c7b33]/40 bg-[#fcfaf2] px-3.5 py-2 text-xs text-[#10292d]"
        >
          {recognition.poorQualityHint}
        </div>
      )}

      {recognition.hasUntranscribedAudio && (
        <div
          role="status"
          className="rounded-xl border border-[#8c7b33]/45 bg-[#fcfaf2] px-3.5 py-2.5 text-xs text-[#10292d]"
        >
          <strong className="text-[#8c7b33]">Untranscribed Audio Detected:</strong> Some audio was
          captured while live speech recognition was disconnected or silent. Review the transcript
          carefully and add any missed steps manually.
        </div>
      )}

      {recognition.audioBlobUrl && (
        <div className="rounded-xl border border-[#e2e0d6] bg-white px-3.5 py-2.5 text-xs text-[#10292d]">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
            <strong>Temporary Session Audio Recording ({recognition.audioChunksCount} chunks)</strong>
            <span className="text-[11px] text-[#66726f]">
              Held in browser memory for this session only
            </span>
          </div>
          <audio controls src={recognition.audioBlobUrl} className="w-full" />
        </div>
      )}

      {recognition.errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900"
        >
          {recognition.errorMessage}
        </div>
      )}

      {recognition.hasProvisionalSpeech && (
        <div
          role="status"
          className="rounded-xl border border-[#8c7b33]/55 bg-[#fcfaf2] px-3.5 py-2.5 text-xs text-[#10292d]"
        >
          <strong className="text-[#8c7b33]">
            Provisional Speech Preserved — Review Required ({recognition.provisionalSegmentsCount}{" "}
            provisional, {recognition.finalizedSegmentsCount} finalized):
          </strong>{" "}
          Some words were captured as interim speech when recognition paused, restarted, or stopped.
          Review and edit the transcript below before confirming.
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-[#66726f]">
            {recognition.segments
              .filter((seg) => seg.source === "provisional")
              .map((seg) => (
                <li key={seg.id}>
                  <span className="font-medium text-[#10292d]">Provisional (i{seg.sessionToken}):</span>{" "}
                  &ldquo;{seg.text}&rdquo;
                </li>
              ))}
          </ul>
        </div>
      )}

      {recognition.unfinalizedInterimWarning && !recognition.hasProvisionalSpeech && (
        <div
          role="status"
          className="rounded-xl border border-[#8c7b33]/45 bg-[#fcfaf2] px-3.5 py-2 text-xs text-[#10292d]"
        >
          <strong className="text-[#8c7b33]">Unfinalized Interim Speech:</strong>{" "}
          {recognition.unfinalizedInterimWarning}
        </div>
      )}

      {recognition.diagnosticLogs.length > 0 && (
        <div className="rounded-xl border border-[#e2e0d6] bg-white px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowDiagnostics((prev) => !prev)}
              className="font-medium text-[#0f3238] hover:underline"
            >
              {showDiagnostics
                ? `Hide Speech Diagnostics (${recognition.diagnosticLogs.length})`
                : `Show Speech Diagnostics (${recognition.diagnosticLogs.length})`}
            </button>
            <span className="text-[11px] text-[#66726f]">
              Instance #{recognition.activeInstanceId || 0} · Finalized:{" "}
              {recognition.finalizedSegmentsCount} · Provisional:{" "}
              {recognition.provisionalSegmentsCount} · Last:{" "}
              {recognition.lastResultClassification} · Accepted: {recognition.acceptedResultsCount}{" "}
              · Rejected: {recognition.rejectedResultsCount}
            </span>
          </div>
          {showDiagnostics && (
            <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto font-mono text-[11px] text-[#66726f]">
              {recognition.diagnosticLogs.slice(-15).map((entry, idx) => (
                <li key={`${entry.timestamp}-${idx}`}>
                  [{entry.timestamp.slice(11, 19)}] s{entry.sessionId}/i{entry.instanceId}{" "}
                  <strong className="text-[#10292d]">{entry.event}</strong>
                  {entry.errorCode ? ` err=${entry.errorCode}` : ""}
                  {typeof entry.isFinal === "boolean"
                    ? ` ${entry.isFinal ? "FINAL" : "INTERIM"}`
                    : ""}
                  {typeof entry.accepted === "boolean"
                    ? ` ${entry.accepted ? "ACCEPTED" : `REJECTED(${entry.rejectionReason ?? "unknown"})`}`
                    : ""}
                  {typeof entry.resultIndex === "number"
                    ? ` idx=${entry.resultIndex} res=${entry.resultsCount}`
                    : ""}
                  {typeof entry.transcriptLengthBefore === "number"
                    ? ` len=${entry.transcriptLengthBefore}->${entry.transcriptLengthAfter}`
                    : ""}
                  {entry.rawText ? ` text="${entry.rawText}"` : ""}
                  {` segs=${entry.segmentsCount} mr=${entry.mediaRecorderState}(${entry.audioChunksCount})`}
                  {entry.detail ? ` (${entry.detail})` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {recognition.interimTranscript && (
        <div
          aria-live="polite"
          className="rounded-xl border border-dashed border-[#8c7b33] bg-white px-3.5 py-2 text-xs text-[#10292d]"
        >
          <strong>Live recognition (interim — not finalized yet):</strong>{" "}
          {recognition.interimTranscript}
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={inputId} className="block text-xs font-medium text-[#10292d]">
            {title} — Confirmed / Editable Final Transcript
          </label>
          <button
            type="button"
            onClick={() => setIsEditing((prev) => !prev)}
            className="text-xs font-medium text-[#0f3238] hover:underline"
          >
            {isEditing ? "Lock Editing" : "Edit Transcript"}
          </button>
        </div>
        <textarea
          id={inputId}
          rows={3}
          readOnly={!isEditing}
          value={recognition.finalTranscript}
          onChange={(e) => recognition.updateTranscript(e.target.value)}
          placeholder={placeholder}
          className={`kr-input mt-1.5 ${recognition.locale === "te-IN" ? "telugu-text" : ""} ${
            !isEditing ? "bg-[#faf9f6] text-[#66726f]" : ""
          }`}
        />
      </div>

      {hasEditedRecognizedText && (
        <div className="rounded-xl border border-[#e2e0d6] bg-white px-3 py-2 text-xs text-[#66726f]">
          <strong className="text-[#10292d]">Original recognized speech preserved:</strong>{" "}
          {recognition.originalRecognizedTranscript}
        </div>
      )}

      {vocabSuggestions.length > 0 && (
        <div className="rounded-xl border border-[#8c7b33]/35 bg-[#fcfaf2] px-3.5 py-2.5 text-xs text-[#10292d]">
          <div className="font-medium text-[#8c7b33]">
            Trade Vocabulary Correction Suggestions (click to apply manually; original kept):
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {vocabSuggestions.map((s) => (
              <button
                key={`${s.matchedText}-${s.suggestedTerm}`}
                type="button"
                onClick={() =>
                  recognition.updateTranscript(
                    applyVocabularySuggestion(
                      recognition.finalTranscript,
                      s.matchedText,
                      s.suggestedTerm
                    )
                  )
                }
                className="rounded-full border border-[#8c7b33]/40 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0f3238] hover:border-[#0f3238]"
              >
                Replace &ldquo;{s.matchedText}&rdquo; &rarr; {s.suggestedTerm}
              </button>
            ))}
          </div>
        </div>
      )}

      {tradeTerms.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#66726f]">
          <span className="font-medium text-[#10292d]">Trade vocabulary reference:</span>
          {tradeTerms.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() =>
                recognition.updateTranscript(
                  recognition.finalTranscript.trim()
                    ? `${recognition.finalTranscript.trim()} ${term}`
                    : term
                )
              }
              title={`Insert "${term}"`}
              className="rounded-full border border-[#e2e0d6] bg-white px-2 py-0.5 text-[11px] text-[#0f3238] hover:border-[#0f3238]"
            >
              + {term}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        {showConfirmCheckbox ? (
          <label className="flex items-center gap-2 text-xs font-medium text-[#10292d]">
            <input
              type="checkbox"
              checked={recognition.isConfirmed}
              onChange={(e) => {
                recognition.setIsConfirmed(e.target.checked);
                if (e.target.checked && onConfirmText) {
                  onConfirmText(recognition.finalTranscript);
                }
              }}
              className="h-4 w-4 rounded border-[#e2e0d6] accent-[#0f3238]"
            />
            <span>{confirmLabel}</span>
          </label>
        ) : (
          <span className="text-xs text-[#66726f]">
            Only confirmed final transcript text is submitted; interim speech is never submitted.
          </span>
        )}

        <div className="flex flex-wrap gap-2">
          {!showConfirmCheckbox && onConfirmText && (
            <button
              type="button"
              disabled={!recognition.finalTranscript.trim()}
              onClick={() => {
                recognition.setIsConfirmed(true);
                onConfirmText(recognition.finalTranscript.trim());
              }}
              className="kr-btn kr-btn-lilac !min-h-[34px] !px-3.5 text-xs"
            >
              {confirmLabel}
            </button>
          )}
          <button
            type="button"
            disabled={!recognition.finalTranscript && !recognition.interimTranscript}
            onClick={recognition.clearTranscript}
            className="kr-btn kr-btn-ghost !min-h-[34px] !px-3.5 text-xs text-[#66726f]"
          >
            Clear Transcript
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
    <div className="kr-paper-soft space-y-2.5 p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="text-xs">
          <span className="font-semibold text-[#10292d]">
            {profile.label} Voice ({profile.traits.join(", ")})
          </span>
          <span className="ml-2 text-[#66726f]">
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
            className="kr-btn kr-btn-dark !min-h-[34px] !px-3.5 text-xs"
          >
            {speakLabel}
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || synthesis.status !== "speaking"}
            onClick={synthesis.pause}
            className="kr-btn kr-btn-ghost !min-h-[34px] !px-3 text-xs"
          >
            Pause
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || synthesis.status !== "paused"}
            onClick={synthesis.resume}
            className="kr-btn kr-btn-ghost !min-h-[34px] !px-3 text-xs"
          >
            Resume
          </button>
          <button
            type="button"
            disabled={
              !synthesis.supported ||
              (synthesis.status !== "speaking" && synthesis.status !== "paused")
            }
            onClick={synthesis.stop}
            className="kr-btn kr-btn-ghost !min-h-[34px] !px-3 text-xs"
          >
            Stop
          </button>
          <button
            type="button"
            disabled={!synthesis.supported || !synthesis.lastSpokenText}
            onClick={synthesis.replay}
            className="kr-btn kr-btn-lilac !min-h-[34px] !px-3 text-xs"
          >
            Replay
          </button>
        </div>
      </div>

      {!synthesis.supported && (
        <p role="status" className="text-xs text-[#8c7b33]">
          Browser SpeechSynthesis API is unavailable in this environment.
        </p>
      )}

      {synthesis.supported && !synthesis.hasVoiceForLocale && synthesis.voices.length > 0 && (
        <p
          role="status"
          className="rounded-xl border border-[#8c7b33]/35 bg-[#fcfaf2] px-3 py-1.5 text-xs text-[#10292d]"
        >
          Missing voice: no {getLanguageLabelForLocale(synthesis.locale)} voice is installed on
          this device. Text display remains active and will not silently switch to English.
        </p>
      )}

      {synthesis.statusMessage && (
        <p
          role="status"
          className={`text-xs ${
            synthesis.status === "missing_voice" || synthesis.status === "error"
              ? "font-medium text-[#8c7b33]"
              : "text-[#0f3238]"
          }`}
        >
          {synthesis.statusMessage}
        </p>
      )}
    </div>
  );
}
