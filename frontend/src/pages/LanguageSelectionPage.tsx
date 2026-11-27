import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { useAppContext } from "../context/AppContext";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";
import {
  findVoiceForLocale,
  getAvailableDeviceVoices,
  isSpeechSynthesisSupported,
} from "../utils/voiceEngine";

export function LanguageSelectionPage() {
  const navigate = useNavigate();
  const {
    selectedLanguageCode,
    setSelectedLanguageCode,
    roleMode,
    setNotification,
  } = useAppContext();

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    getAvailableDeviceVoices()
  );

  useEffect(() => {
    if (!isSpeechSynthesisSupported()) return;
    const refresh = () => setVoices(getAvailableDeviceVoices());
    refresh();
    const synth = window.speechSynthesis;
    synth?.addEventListener?.("voiceschanged", refresh);
    return () => {
      synth?.removeEventListener?.("voiceschanged", refresh);
    };
  }, []);

  return (
    <AppShell
      title="Language Selection & Capability Transparency"
      subtitle="Select the capture and guide language. Browser voice availability is inspected live on this device without overclaiming."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Trade", to: "/trade" },
        { label: "Language Selection" },
      ]}
    >
      <div className="rounded-xl border border-[#416B8A]/30 bg-white p-4 text-sm text-[#172536]">
        <strong>Honest Language &amp; Voice Policy:</strong> Missing language voices are never
        silently replaced with English playback. If your browser/OS lacks a voice for a chosen
        locale (such as <code>te-IN</code> or <code>ml-IN</code>), text capture and typed fallback
        remain fully functional.
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {LANGUAGE_CAPABILITIES.map((lang) => {
          const isSelected = selectedLanguageCode === lang.code;
          const deviceVoice = findVoiceForLocale(voices, lang.locale);

          return (
            <div
              key={lang.code}
              className={`flex flex-col justify-between rounded-xl border p-5 shadow-sm ${
                isSelected
                  ? "border-[#172536] bg-white ring-2 ring-[#172536]/15"
                  : "border-[#E7E5DF] bg-white"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-lg font-bold text-[#172536]">
                      {lang.name}
                    </h2>
                    <div
                      className={`text-base font-medium text-[#416B8A] ${
                        lang.code === "te" ? "telugu-text" : ""
                      }`}
                    >
                      {lang.nativeName} · <code className="text-xs">{lang.locale}</code>
                    </div>
                  </div>
                  <span
                    className={`rounded px-2.5 py-0.5 text-xs font-semibold ${
                      lang.supportTier === "primary"
                        ? "bg-[#758777]/20 text-[#374B39]"
                        : "bg-[#E7E5DF] text-[#777B80]"
                    }`}
                  >
                    {lang.supportTier === "primary" ? "Primary Support" : "Partial Support"}
                  </span>
                </div>

                <p
                  className={`mt-3 rounded-lg bg-[#F7F6F2] p-2.5 text-xs text-[#172536] ${
                    lang.code === "te" ? "telugu-text" : ""
                  }`}
                >
                  {lang.sampleGreeting}
                </p>

                <dl className="mt-3 space-y-1.5 text-xs text-[#777B80]">
                  <div>
                    <dt className="font-semibold text-[#172536]">Device Browser Voice:</dt>
                    <dd>
                      {deviceVoice
                        ? `Available (${deviceVoice.name})`
                        : `Not detected on this device for ${lang.locale}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#172536]">UI Labels:</dt>
                    <dd>{lang.uiCopyStatus}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#172536]">Capture &amp; Storage:</dt>
                    <dd>{lang.captureStatus}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold text-[#172536]">Speech Note:</dt>
                    <dd>{lang.speechNote}</dd>
                  </div>
                </dl>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedLanguageCode(lang.code);
                  setNotification(
                    `Active language set to ${lang.name} (${lang.nativeName}, ${lang.locale}).`
                  );
                }}
                className={`mt-4 w-full rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  isSelected
                    ? "bg-[#172536] text-white"
                    : "border border-[#172536] text-[#172536] hover:bg-[#F7F6F2]"
                }`}
              >
                {isSelected ? "Selected Language" : `Use ${lang.name}`}
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() =>
            navigate(roleMode === "apprentice" ? "/apprentice" : "/master/record")
          }
          className="rounded-lg bg-[#172536] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90"
        >
          {roleMode === "apprentice"
            ? "Continue to Apprentice Dashboard"
            : "Start New Knowledge Capture"}
        </button>
        <button
          type="button"
          onClick={() => navigate("/settings/voice")}
          className="rounded-lg border border-[#E7E5DF] bg-white px-4 py-2.5 text-sm font-semibold text-[#172536] hover:bg-[#F7F6F2]"
        >
          Inspect Browser Voices
        </button>
      </div>
    </AppShell>
  );
}
