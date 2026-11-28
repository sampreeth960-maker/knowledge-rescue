import { Link } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";
import { detectBrowserSpeechCapabilities } from "../utils/speechSupport";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";
import { findVoiceForLocale, getAvailableDeviceVoices } from "../utils/voiceEngine";

export function ApplicationSettingsPage() {
  const {
    roleMode,
    round2DemoAccess,
    activeWorker,
    activeTrade,
    selectedLanguageCode,
    diagnostics,
    refreshFoundationData,
  } = useAppContext();

  const speechCaps = detectBrowserSpeechCapabilities();
  const deviceVoices = getAvailableDeviceVoices();

  return (
    <AppShell
      title="Application Settings & Diagnostics"
      eyebrow="Local Repository Telemetry"
      subtitle="Active user profile, backend health diagnostics, browser speech capabilities, and prototype security notice."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Application Settings" },
      ]}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="kr-paper p-6">
          <TealLabel>Session State</TealLabel>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-[#10292d]">
            Active Profile &amp; Context
          </h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-2 border-b border-[#e2e0d6] pb-2">
              <dt className="text-[#66726f]">Worker Profile</dt>
              <dd className="font-medium text-[#10292d]">
                {activeWorker ? activeWorker.full_name : "None selected"}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-[#e2e0d6] pb-2">
              <dt className="text-[#66726f]">Selected Role View</dt>
              <dd className="font-medium text-[#10292d]">{roleMode}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-[#e2e0d6] pb-2">
              <dt className="text-[#66726f]">Selected Trade</dt>
              <dd className="font-medium text-[#10292d]">
                {activeTrade?.name ?? "Motorcycle Mechanics"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#66726f]">Selected Language</dt>
              <dd className="font-medium text-[#10292d]">
                {selectedLanguageCode.toUpperCase()}
              </dd>
            </div>
          </dl>

          <div className="mt-5 flex flex-wrap gap-2.5">
            {!round2DemoAccess && (
              <Link
                to="/login"
                className="kr-btn kr-btn-ghost !min-h-[34px] !px-3.5 text-xs"
              >
                Change Role / Profile
              </Link>
            )}
            <Link
              to="/trade"
              className="kr-btn kr-btn-ghost !min-h-[34px] !px-3.5 text-xs"
            >
              Change Trade
            </Link>
            <Link
              to="/language"
              className="kr-btn kr-btn-ghost !min-h-[34px] !px-3.5 text-xs"
            >
              Change Language
            </Link>
          </div>
        </section>

        <section className="kr-paper p-6">
          <TealLabel>Hardware &amp; Voice API</TealLabel>
          <h2 className="mt-2 text-lg font-medium tracking-tight text-[#10292d]">
            Browser Speech Capabilities
          </h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between border-b border-[#e2e0d6] pb-2">
              <dt className="text-[#66726f]">Web Speech Recognition</dt>
              <dd className="font-medium text-[#10292d]">
                {speechCaps.hasSpeechRecognition
                  ? "Supported by browser"
                  : "Not supported (text fallback active)"}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[#e2e0d6] pb-2">
              <dt className="text-[#66726f]">Speech Synthesis Playback</dt>
              <dd className="font-medium text-[#10292d]">
                {speechCaps.hasSpeechSynthesis ? "Available" : "Unavailable"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#66726f]">MediaRecorder Microphone</dt>
              <dd className="font-medium text-[#10292d]">
                {speechCaps.hasMediaRecorder ? "Available" : "Unavailable"}
              </dd>
            </div>
          </dl>
          <div className="mt-4 border-t border-[#e2e0d6] pt-3 text-xs text-[#66726f]">
            Installed TTS voices detected:{" "}
            {LANGUAGE_CAPABILITIES.filter((l) => findVoiceForLocale(deviceVoices, l.locale))
              .map((l) => l.locale)
              .join(", ") || "None detected in this browser"}
          </div>
        </section>
      </div>

      <section className="kr-paper p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <TealLabel>Local Storage &amp; API</TealLabel>
            <h2 className="mt-2 text-lg font-medium tracking-tight text-[#10292d]">
              Backend Diagnostics &amp; Optional Provider Status
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshFoundationData()}
            className="kr-btn kr-btn-ghost !min-h-[34px] !px-4 text-xs"
          >
            Refresh Diagnostics
          </button>
        </div>

        {diagnostics ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="kr-paper-soft p-4 text-xs">
              <div className="font-semibold text-[#10292d]">Database &amp; Storage</div>
              <ul className="mt-2 space-y-1 text-[#66726f]">
                <li>SQLite connected: {diagnostics.database_connected ? "Yes" : "No"}</li>
                <li>
                  Foreign keys enforced: {diagnostics.sqlite_foreign_keys_enabled ? "Yes" : "No"}
                </li>
                <li>Storage writable: {diagnostics.storage_writable ? "Yes" : "No"}</li>
                <li>
                  Deterministic local mode: {diagnostics.deterministic_local_mode ? "Active" : "Opt-in"}
                </li>
                <li>
                  Workers registered: {diagnostics.counts.workers} · Interviews recorded:{" "}
                  {diagnostics.counts.interview_sessions}
                </li>
                <li>
                  Guides: {diagnostics.counts.guides_total} total ({diagnostics.counts.guides_approved}{" "}
                  approved, {diagnostics.counts.guides_verified} verified)
                </li>
              </ul>
            </div>

            <div className="kr-paper-soft p-4 text-xs">
              <div className="font-semibold text-[#10292d]">
                Optional API Keys (Zero Mandatory Keys)
              </div>
              <ul className="mt-2 space-y-1.5">
                {diagnostics.optional_providers.map((p) => (
                  <li key={p.provider_id} className="flex items-center justify-between gap-2">
                    <span className="text-[#10292d]">{p.name}</span>
                    <span className="rounded-full border border-[#e2e0d6] bg-white px-2.5 py-0.5 font-medium text-[#66726f]">
                      {p.status_message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#66726f]">Diagnostics unavailable.</p>
        )}
      </section>

      <section className="kr-paper p-6">
        <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
          Authentication &amp; Governance Posture
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-[#66726f]">
          Knowledge Rescue enforces server-side session tokens with logout revocation, login rate
          limiting, CSRF protection, apprentice-only public registration, and authorized
          senior/reviewer provisioning. Demonstration data seeding is disabled.
        </p>
      </section>
    </AppShell>
  );
}
