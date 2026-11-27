import { useEffect, useState } from "react";
import {
  apiClient,
  DiagnosticsPayload,
  HealthStatus,
  TradeProfile,
} from "../api/client";

export function HomePage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [diagnostics, setDiagnostics] = useState<DiagnosticsPayload | null>(null);
  const [trades, setTrades] = useState<TradeProfile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiClient.getHealth(),
      apiClient.getDiagnostics(),
      apiClient.getTrades(),
    ])
      .then(([healthData, diagData, tradeData]) => {
        if (!active) return;
        setHealth(healthData);
        setDiagnostics(diagData);
        setTrades(tradeData);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to reach backend API");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
              Phase 1: Technical Foundation
            </span>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              Knowledge Rescue Platform Shell
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Voice-first practical knowledge preservation for India&apos;s skilled workforce.
              Full capture, review, and apprentice workflows will be built in subsequent phases.
            </p>
          </div>
          {health && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm">
              <div className="font-semibold text-emerald-900">
                API Status: {health.status.toUpperCase()}
              </div>
              <div className="text-xs text-emerald-700">
                DB: {health.database_status} · Storage: {health.storage_status}
              </div>
            </div>
          )}
        </div>
      </section>

      {loading && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Checking backend health and diagnostics...
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Backend proxy check: {error}. Start the FastAPI backend to inspect live diagnostics.
        </div>
      )}

      {diagnostics && (
        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Optional Integrations (No Mandatory API Keys)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Deterministic local mode:{" "}
              <span className="font-medium text-slate-800">
                {diagnostics.deterministic_local_mode ? "Active" : "Optional opt-in enabled"}
              </span>
            </p>
            <ul className="mt-4 space-y-3">
              {diagnostics.optional_providers.map((provider) => (
                <li
                  key={provider.provider_id}
                  className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-800">{provider.name}</span>
                    <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                      {provider.status_message}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{provider.local_fallback}</p>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Trades &amp; Repository Readiness
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Approved Guides</div>
                <div className="text-lg font-bold text-slate-900">
                  {diagnostics.counts.guides_approved} / {diagnostics.counts.guides_total}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3">
                <div className="text-xs text-slate-500">Registered Workers</div>
                <div className="text-lg font-bold text-slate-900">
                  {diagnostics.counts.workers}
                </div>
              </div>
            </div>

            <ul className="mt-4 space-y-2">
              {trades.map((trade) => (
                <li
                  key={trade.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-sm"
                >
                  <span className="font-medium text-slate-800">{trade.name}</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                    {trade.pilot_status}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
