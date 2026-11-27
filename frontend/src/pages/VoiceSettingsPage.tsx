import { useEffect, useState } from "react";
import { AppShell } from "../components/AppShell";
import { useAppContext } from "../context/AppContext";
import {
  detectBrowserSpeechCapabilities,
  getBrowserVoices,
  speakPromptText,
} from "../utils/speechSupport";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";

export function VoiceSettingsPage() {
  const {
    selectedLanguageCode,
    setSelectedLanguageCode,
    voiceSettings,
    setVoiceSettings,
    resetVoiceSettings,
    setNotification,
  } = useAppContext();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => getBrowserVoices());
  const [previewStatus, setPreviewStatus] = useState<string | null>(null);
  const speechCaps = detectBrowserSpeechCapabilities();

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const refreshVoices = () => setVoices(getBrowserVoices());
    refreshVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", refreshVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", refreshVoices);
    };
  }, []);

  const langVoiceMatches = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(selectedLanguageCode.toLowerCase())
  );

  return (
    <AppShell
      title="Voice & Playback Settings"
      subtitle="Inspect actual browser voices on this device and configure playback rates without overpromising unavailable language voices."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Voice Settings" },
      ]}
    >
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-5 rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-7">
          <div>
            <label htmlFor="voice-lang" className="block text-xs font-semibold text-[#172536]">
              Target Language Preference
            </label>
            <select
              id="voice-lang"
              value={selectedLanguageCode}
              onChange={(e) => setSelectedLanguageCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              {LANGUAGE_CAPABILITIES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName})
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[#777B80]">
              {langVoiceMatches.length > 0
                ? `${langVoiceMatches.length} matching voice(s) detected on this device for "${selectedLanguageCode}".`
                : `No native "${selectedLanguageCode}" speech voice detected on this device/browser. Browser voices are OS-dependent.`}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="master-speed" className="block text-xs font-semibold text-[#172536]">
                Master Voice Speed ({voiceSettings.masterSpeed.toFixed(2)}x)
              </label>
              <input
                id="master-speed"
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={voiceSettings.masterSpeed}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, masterSpeed: Number(e.target.value) })
                }
                className="mt-2 w-full"
              />
            </div>

            <div>
              <label htmlFor="apprentice-speed" className="block text-xs font-semibold text-[#172536]">
                Apprentice Voice Speed ({voiceSettings.apprenticeSpeed.toFixed(2)}x)
              </label>
              <input
                id="apprentice-speed"
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={voiceSettings.apprenticeSpeed}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, apprenticeSpeed: Number(e.target.value) })
                }
                className="mt-2 w-full"
              />
            </div>

            <div>
              <label htmlFor="voice-pitch" className="block text-xs font-semibold text-[#172536]">
                Pitch ({voiceSettings.pitch.toFixed(2)})
              </label>
              <input
                id="voice-pitch"
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={voiceSettings.pitch}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, pitch: Number(e.target.value) })
                }
                className="mt-2 w-full"
              />
            </div>
          </div>

          <div>
            <label htmlFor="device-voice-select" className="block text-xs font-semibold text-[#172536]">
              Detected Device Voice
            </label>
            <select
              id="device-voice-select"
              value={voiceSettings.preferredVoiceURI}
              onChange={(e) =>
                setVoiceSettings({ ...voiceSettings, preferredVoiceURI: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              <option value="">Browser default voice</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                const res = speakPromptText(
                  "Check clutch lever free play before dismantling the cover.",
                  {
                    langCode: selectedLanguageCode,
                    rate: voiceSettings.masterSpeed,
                    pitch: voiceSettings.pitch,
                    voiceURI: voiceSettings.preferredVoiceURI,
                  }
                );
                setPreviewStatus(
                  res.spoken
                    ? "Playing sample prompt via browser speech synthesis."
                    : res.reason ?? "Speech synthesis unavailable."
                );
              }}
              className="rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172536]/90"
            >
              Preview Master Voice
            </button>
            <button
              type="button"
              onClick={() => {
                resetVoiceSettings();
                setNotification("Voice speed and pitch settings reset to defaults.");
              }}
              className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-4 py-2 text-sm font-semibold text-[#172536]"
            >
              Reset Settings
            </button>
          </div>

          {previewStatus && (
            <p role="status" className="text-xs text-[#416B8A]">
              {previewStatus}
            </p>
          )}
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Detected Browser Voices ({voices.length})
          </h2>
          <p className="mt-1 text-xs text-[#777B80]">
            Speech Synthesis API: {speechCaps.hasSpeechSynthesis ? "Available" : "Unavailable"} ·
            Speech Recognition API: {speechCaps.hasSpeechRecognition ? "Available" : "Unavailable"}
          </p>
          {voices.length === 0 ? (
            <p className="mt-3 text-sm text-[#777B80]">
              No browser synthesis voices were reported in this browser session.
            </p>
          ) : (
            <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto text-xs">
              {voices.map((voice) => (
                <li
                  key={voice.voiceURI}
                  className="flex items-center justify-between rounded border border-[#E7E5DF] bg-[#F7F6F2] px-2.5 py-1.5"
                >
                  <span className="font-medium text-[#172536]">{voice.name}</span>
                  <span className="text-[#777B80]">{voice.lang}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}
