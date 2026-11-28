import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { TealLabel } from "../components/TealPrimitives";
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
      eyebrow="Multilingual Integrity"
      subtitle="Select the capture and guide language. Browser voice availability is inspected live on this device without overclaiming."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Trade", to: "/trade" },
        { label: "Language Selection" },
      ]}
    >
      <div className="kr-paper p-5 text-sm text-[#10292d]">
        <TealLabel>Voice Integrity Policy</TealLabel>
        <p className="mt-2 leading-relaxed">
          <strong>Honest Language &amp; Voice Policy:</strong> Missing language voices are never
          silently replaced with English playback. If your browser/OS lacks a voice for a chosen
          locale (such as <code>te-IN</code> or <code>ml-IN</code>), text capture and typed fallback
          remain fully functional.
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {LANGUAGE_CAPABILITIES.map((lang) => {
          const isSelected = selectedLanguageCode === lang.code;
          const deviceVoice = findVoiceForLocale(voices, lang.locale);

          return (
            <div
              key={lang.code}
              className={`kr-paper flex flex-col justify-between p-5 ${isSelected ? "!border-[#0f3238] ring-2 ring-[#0f3238]/12" : ""
                }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-medium tracking-tight text-[#10292d]">
                      {lang.name}
                    </h2>
                    <div
                      className={`text-sm font-medium text-[#8c7b33] ${lang.code === "te" ? "telugu-text" : ""
                        }`}
                    >
                      {lang.nativeName} · <code className="text-xs text-[#66726f]">{lang.locale}</code>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${lang.supportTier === "primary"
                      ? "bg-[#2f7d57]/12 text-[#2f7d57]"
                      : "bg-[#e2e0d6] text-[#66726f]"
                      }`}
                  >
                    {lang.supportTier === "primary" ? "Primary Support" : "Partial Support"}
                  </span>
                </div>

                <p
                  className={`kr-paper-soft mt-3 p-3 text-xs text-[#10292d] ${lang.code === "te" ? "telugu-text" : ""
                    }`}
                >
                  {lang.sampleGreeting}
                </p>

                <dl className="mt-3 space-y-1.5 text-xs text-[#66726f]">
                  <div>
                    <dt className="font-medium text-[#10292d]">Device Browser Voice:</dt>
                    <dd>
                      {deviceVoice
                        ? `Available (${deviceVoice.name})`
                        : `Not detected on this device for ${lang.locale}`}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#10292d]">UI Labels:</dt>
                    <dd>{lang.uiCopyStatus}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#10292d]">Capture &amp; Storage:</dt>
                    <dd>{lang.captureStatus}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#10292d]">Speech Note:</dt>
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
                className={`kr-btn mt-4 w-full ${isSelected ? "kr-btn-dark" : "kr-btn-ghost"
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
          className="kr-btn kr-btn-dark"
        >
          {roleMode === "apprentice"
            ? "Continue to Apprentice Dashboard"
            : "Start New Knowledge Capture"}
        </button>
        <button
          type="button"
          onClick={() => navigate("/settings/voice")}
          className="kr-btn kr-btn-lilac"
        >
          Inspect Browser Voices
        </button>
      </div>
    </AppShell>
  );
}
