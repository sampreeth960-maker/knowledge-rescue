import { AppShell } from "../components/AppShell";
import { SpeechSynthesisControls } from "../components/VoiceControls";
import { useAppContext } from "../context/AppContext";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";
import {
  findVoiceForLocale,
  getSpeechRecognitionConstructor,
  VOICE_PERSONALITIES,
} from "../utils/voiceEngine";

export function VoiceSettingsPage() {
  const {
    selectedLanguageCode,
    setSelectedLanguageCode,
    voiceSettings,
    setVoiceSettings,
    resetVoiceSettings,
    setNotification,
  } = useAppContext();

  const masterSynth = useSpeechSynthesis({
    languageCode: selectedLanguageCode,
    rate: voiceSettings.masterSpeed,
    pitch: voiceSettings.masterPitch,
    preferredVoiceURI: voiceSettings.preferredVoiceURI,
  });

  const apprenticeSynth = useSpeechSynthesis({
    languageCode: selectedLanguageCode,
    rate: voiceSettings.apprenticeSpeed,
    pitch: voiceSettings.apprenticePitch,
    preferredVoiceURI: voiceSettings.preferredVoiceURI,
  });

  const voices = masterSynth.voices;
  const targetLocale = masterSynth.locale;
  const baseLang = targetLocale.split("-")[0];
  const matchingLocaleVoices = voices.filter(
    (v) => v.lang.toLowerCase().split("-")[0] === baseLang
  );
  const recognitionSupported = Boolean(getSpeechRecognitionConstructor());

  return (
    <AppShell
      title="Voice & Playback Settings"
      subtitle="Configure Master Mechanic and Apprentice voice personalities, inspect actual device voices, and test playback."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Voice Settings" },
      ]}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[#172536]">
              {VOICE_PERSONALITIES.master.label} Voice Personality
            </h2>
            <span className="rounded bg-[#F7F6F2] px-2.5 py-0.5 text-xs font-semibold text-[#172536]">
              Default: {VOICE_PERSONALITIES.master.defaultSpeed}x
            </span>
          </div>
          <p className="mt-1 text-xs text-[#777B80]">
            Traits: {VOICE_PERSONALITIES.master.traits.join(" · ")}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="master-speed" className="block text-xs font-semibold text-[#172536]">
                Master Speed ({voiceSettings.masterSpeed.toFixed(2)}x)
              </label>
              <input
                id="master-speed"
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={voiceSettings.masterSpeed}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, masterSpeed: Number(e.target.value) })
                }
                className="mt-1.5 w-full"
              />
            </div>
            <div>
              <label htmlFor="master-pitch" className="block text-xs font-semibold text-[#172536]">
                Master Pitch ({voiceSettings.masterPitch.toFixed(2)})
              </label>
              <input
                id="master-pitch"
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={voiceSettings.masterPitch}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, masterPitch: Number(e.target.value) })
                }
                className="mt-1.5 w-full"
              />
            </div>
          </div>
          <div className="mt-4">
            <SpeechSynthesisControls
              personality="master"
              synthesis={masterSynth}
              textToSpeak="Before opening the clutch cover, place the motorcycle on its center stand and check lever free play."
              speakLabel="Preview Master Voice"
            />
          </div>
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-base font-bold text-[#172536]">
              {VOICE_PERSONALITIES.apprentice.label} Voice Personality
            </h2>
            <span className="rounded bg-[#F7F6F2] px-2.5 py-0.5 text-xs font-semibold text-[#172536]">
              Default: {VOICE_PERSONALITIES.apprentice.defaultSpeed}x
            </span>
          </div>
          <p className="mt-1 text-xs text-[#777B80]">
            Traits: {VOICE_PERSONALITIES.apprentice.traits.join(" · ")}
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="apprentice-speed" className="block text-xs font-semibold text-[#172536]">
                Apprentice Speed ({voiceSettings.apprenticeSpeed.toFixed(2)}x)
              </label>
              <input
                id="apprentice-speed"
                type="range"
                min={0.7}
                max={1.3}
                step={0.05}
                value={voiceSettings.apprenticeSpeed}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, apprenticeSpeed: Number(e.target.value) })
                }
                className="mt-1.5 w-full"
              />
            </div>
            <div>
              <label htmlFor="apprentice-pitch" className="block text-xs font-semibold text-[#172536]">
                Apprentice Pitch ({voiceSettings.apprenticePitch.toFixed(2)})
              </label>
              <input
                id="apprentice-pitch"
                type="range"
                min={0.75}
                max={1.3}
                step={0.05}
                value={voiceSettings.apprenticePitch}
                onChange={(e) =>
                  setVoiceSettings({ ...voiceSettings, apprenticePitch: Number(e.target.value) })
                }
                className="mt-1.5 w-full"
              />
            </div>
          </div>
          <div className="mt-4">
            <SpeechSynthesisControls
              personality="apprentice"
              synthesis={apprenticeSynth}
              textToSpeak="Here is the verified step from Ramesh Kulkarni: check for 10 to 15 millimeters of clutch lever free play first."
              speakLabel="Preview Apprentice Voice"
            />
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="space-y-4 rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-6">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Language &amp; Dynamic Voice Selection
          </h2>

          <div>
            <label htmlFor="voice-lang" className="block text-xs font-semibold text-[#172536]">
              Target Locale
            </label>
            <select
              id="voice-lang"
              value={selectedLanguageCode}
              onChange={(e) => setSelectedLanguageCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              {LANGUAGE_CAPABILITIES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name} ({l.nativeName}) — {l.locale}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="device-voice-select" className="block text-xs font-semibold text-[#172536]">
              Matching Device Voices for {targetLocale} ({matchingLocaleVoices.length})
            </label>
            <select
              id="device-voice-select"
              value={voiceSettings.preferredVoiceURI}
              onChange={(e) =>
                setVoiceSettings({ ...voiceSettings, preferredVoiceURI: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
            >
              <option value="">
                {matchingLocaleVoices.length > 0
                  ? `Auto-select best ${targetLocale} voice`
                  : `No ${targetLocale} voice available on this device`}
              </option>
              {matchingLocaleVoices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-xs text-[#777B80]">
              When a locale has zero matching browser voices, Knowledge Rescue explicitly reports
              the missing voice instead of silently switching to English.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              resetVoiceSettings();
              setNotification(
                "Voice settings reset (Master 0.95x, Apprentice 0.85x)."
              );
            }}
            className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-4 py-2 text-sm font-semibold text-[#172536]"
          >
            Reset Voice Defaults (Master 0.95x / Apprentice 0.85x)
          </button>
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-6">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Locale Voice Availability Matrix (Live Browser Detection)
          </h2>
          <p className="mt-1 text-xs text-[#777B80]">
            SpeechRecognition API: {recognitionSupported ? "Available" : "Unavailable"} ·
            SpeechSynthesis API: {masterSynth.supported ? "Available" : "Unavailable"} · Total
            device voices: {voices.length}
          </p>
          <ul className="mt-3 space-y-2 text-xs">
            {LANGUAGE_CAPABILITIES.map((lang) => {
              const matched = findVoiceForLocale(voices, lang.locale);
              return (
                <li
                  key={lang.code}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-2"
                >
                  <span className="font-semibold text-[#172536]">
                    {lang.name} ({lang.locale})
                  </span>
                  <span
                    className={matched ? "font-semibold text-[#374B39]" : "text-[#777B80]"}
                  >
                    {matched ? `Available: ${matched.name}` : "Missing on device"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </AppShell>
  );
}
