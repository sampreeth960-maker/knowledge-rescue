import { useState } from "react";
import { Link } from "react-router-dom";
import { apiClient } from "../api/client";
import { AppShell } from "../components/AppShell";
import { useAppContext } from "../context/AppContext";
import { detectBrowserSpeechCapabilities } from "../utils/speechSupport";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";
import { findVoiceForLocale, getAvailableDeviceVoices } from "../utils/voiceEngine";

export function ApplicationSettingsPage() {
  const {
    roleMode,
    activeWorker,
    activeTrade,
    selectedLanguageCode,
    diagnostics,
    refreshFoundationData,
    setNotification,
  } = useAppContext();

  const speechCaps = detectBrowserSpeechCapabilities();
  const deviceVoices = getAvailableDeviceVoices();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleConfirmReset = async () => {
    setResetting(true);
    setResetError(null);
    try {
      const res = await apiClient.resetDemoData(true);
      await refreshFoundationData();
      setConfirmOpen(false);
      setNotification(res.message);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : "Failed to reset demo data.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <AppShell
      title="Application Settings & Diagnostics"
      subtitle="Active user profile, backend health diagnostics, browser speech capabilities, and prototype security notice."
      breadcrumbs={[
        { label: "Overview", to: "/" },
        { label: "Application Settings" },
      ]}
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Active Profile &amp; Context
          </h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-2 border-b border-[#E7E5DF] pb-2">
              <dt className="text-[#777B80]">Worker Profile</dt>
              <dd className="font-semibold text-[#172536]">
                {activeWorker ? activeWorker.full_name : "None selected"}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-[#E7E5DF] pb-2">
              <dt className="text-[#777B80]">Selected Role View</dt>
              <dd className="font-semibold text-[#172536]">{roleMode}</dd>
            </div>
            <div className="flex justify-between gap-2 border-b border-[#E7E5DF] pb-2">
              <dt className="text-[#777B80]">Selected Trade</dt>
              <dd className="font-semibold text-[#172536]">
                {activeTrade?.name ?? "Motorcycle Mechanics"}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#777B80]">Selected Language</dt>
              <dd className="font-semibold text-[#172536]">
                {selectedLanguageCode.toUpperCase()}
              </dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-wrap gap-2.5">
            <Link to="/role" className="rounded-lg border border-[#E7E5DF] px-3 py-1.5 text-xs font-semibold text-[#172536]">
              Change Role / Profile
            </Link>
            <Link to="/trade" className="rounded-lg border border-[#E7E5DF] px-3 py-1.5 text-xs font-semibold text-[#172536]">
              Change Trade
            </Link>
            <Link to="/language" className="rounded-lg border border-[#E7E5DF] px-3 py-1.5 text-xs font-semibold text-[#172536]">
              Change Language
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Browser Speech Capabilities
          </h2>
          <dl className="mt-4 space-y-2.5 text-sm">
            <div className="flex justify-between border-b border-[#E7E5DF] pb-2">
              <dt className="text-[#777B80]">Web Speech Recognition</dt>
              <dd className="font-semibold text-[#172536]">
                {speechCaps.hasSpeechRecognition ? "Supported by browser" : "Not supported (text fallback active)"}
              </dd>
            </div>
            <div className="flex justify-between border-b border-[#E7E5DF] pb-2">
              <dt className="text-[#777B80]">Speech Synthesis Playback</dt>
              <dd className="font-semibold text-[#172536]">
                {speechCaps.hasSpeechSynthesis ? "Available" : "Unavailable"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#777B80]">MediaRecorder Microphone</dt>
              <dd className="font-semibold text-[#172536]">
                {speechCaps.hasMediaRecorder ? "Available" : "Unavailable"}
              </dd>
            </div>
          </dl>
          <div className="mt-4 border-t border-[#E7E5DF] pt-3 text-xs text-[#777B80]">
            Installed TTS voices detected:{" "}
            {LANGUAGE_CAPABILITIES.filter((l) => findVoiceForLocale(deviceVoices, l.locale))
              .map((l) => l.locale)
              .join(", ") || "None detected in this browser"}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Backend Diagnostics &amp; Optional Provider Status
          </h2>
          <button
            type="button"
            onClick={() => void refreshFoundationData()}
            className="rounded-lg border border-[#E7E5DF] px-3 py-1.5 text-xs font-semibold text-[#172536] hover:bg-[#F7F6F2]"
          >
            Refresh Diagnostics
          </button>
        </div>

        {diagnostics ? (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4 text-xs">
              <div className="font-semibold text-[#172536]">Database &amp; Storage</div>
              <ul className="mt-2 space-y-1 text-[#777B80]">
                <li>SQLite connected: {diagnostics.database_connected ? "Yes" : "No"}</li>
                <li>Foreign keys enforced: {diagnostics.sqlite_foreign_keys_enabled ? "Yes" : "No"}</li>
                <li>Storage writable: {diagnostics.storage_writable ? "Yes" : "No"}</li>
                <li>Deterministic local mode: {diagnostics.deterministic_local_mode ? "Active" : "Opt-in"}</li>
                <li>
                  Guides: {diagnostics.counts.guides_total} total ({diagnostics.counts.guides_approved}{" "}
                  approved, {diagnostics.counts.guides_demo} demo,{" "}
                  {diagnostics.counts.guides_verified} verified)
                </li>
              </ul>
            </div>

            <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4 text-xs">
              <div className="font-semibold text-[#172536]">Optional API Keys (Zero Mandatory Keys)</div>
              <ul className="mt-2 space-y-1.5">
                {diagnostics.optional_providers.map((p) => (
                  <li key={p.provider_id} className="flex items-center justify-between gap-2">
                    <span className="text-[#172536]">{p.name}</span>
                    <span className="rounded bg-white px-2 py-0.5 font-semibold text-[#777B80]">
                      {p.status_message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <p className="mt-3 text-sm text-[#777B80]">Diagnostics unavailable.</p>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Prototype Security Notice
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#777B80]">
            Knowledge Rescue Phase 2 operates as a local/single-workshop prototype. Authentication
            and cryptographic session tokens are not yet implemented; role switching is structural.
            Do not deploy directly to untrusted public networks without adding authentication.
          </p>
        </section>

        <section className="rounded-xl border border-amber-300 bg-white p-6 shadow-sm">
          <h2 className="font-heading text-base font-bold text-[#172536]">
            Sample Data Reset
          </h2>
          <p className="mt-1.5 text-xs text-[#777B80]">
            Resets seeded demonstration workshops, workers, interviews, and demo guides. Verified
            field captures (<code>origin_type=&quot;verified_capture&quot;</code>) are preserved.
          </p>

          {resetError && (
            <div role="alert" className="mt-3 rounded border border-red-300 bg-red-50 p-2.5 text-xs text-red-900">
              {resetError}
            </div>
          )}

          {!confirmOpen ? (
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="mt-4 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100"
            >
              Reset Demonstration Data...
            </button>
          ) : (
            <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs">
              <p className="font-semibold text-amber-950">
                Confirm reset: this will recreate all demo sample records. Continue?
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={resetting}
                  onClick={() => void handleConfirmReset()}
                  className="rounded bg-[#172536] px-3 py-1.5 font-semibold text-white"
                >
                  {resetting ? "Resetting..." : "Confirm Demo Reset"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="rounded border border-[#E7E5DF] bg-white px-3 py-1.5 font-semibold text-[#172536]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
