import { Link } from "react-router-dom";
import { AppShell } from "../components/AppShell";
import { useAppContext } from "../context/AppContext";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";

const FOUR_STEPS = [
  {
    step: "01",
    title: "Capture from Masters",
    description:
      "Conduct structured voice-first or typed workshop interviews with experienced mechanics and electricians.",
  },
  {
    step: "02",
    title: "Review Original Transcripts",
    description:
      "Inspect and refine answers while preserving the master worker's original phrasing and context.",
  },
  {
    step: "03",
    title: "Verify & Approve Safely",
    description:
      "Check tools, safety precautions, and trade sign-offs—including qualified electrical review—before publishing.",
  },
  {
    step: "04",
    title: "Guide the Next Generation",
    description:
      "Apprentices search and ask questions exclusively against verified, approved guides with zero unverified guessing.",
  },
];

export function LandingPage() {
  const { setRoleMode, diagnostics } = useAppContext();

  return (
    <AppShell
      title="Preserving Experience. Empowering the Next Generation."
      subtitle="A voice-first practical knowledge preservation platform built for India's skilled workforce."
      breadcrumbs={[{ label: "Overview" }]}
    >
      <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <span className="inline-flex rounded-md border border-[#416B8A]/25 bg-[#416B8A]/10 px-3 py-1 text-xs font-semibold text-[#416B8A]">
              Pilot Active: Motorcycle Mechanics · Extensible for Electricians
            </span>
            <h2 className="font-heading text-2xl font-bold text-[#172536] sm:text-3xl">
              Decades of workshop judgement, structured for apprentices.
            </h2>
            <p className="text-sm leading-relaxed text-[#777B80] sm:text-base">
              Senior technicians carry hard-won diagnostic instincts—listening to engine knock,
              spotting clutch glaze, or isolating damp earth leakage—that rarely exist in manuals.
              Knowledge Rescue captures their experience through guided interviews, preserves
              attribution, and shares only verified procedures with apprentices.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/role"
                onClick={() => setRoleMode("master")}
                className="rounded-lg bg-[#172536] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90"
              >
                Start as Master Mechanic
              </Link>
              <Link
                to="/apprentice"
                onClick={() => setRoleMode("apprentice")}
                className="rounded-lg border border-[#416B8A] bg-white px-5 py-2.5 text-sm font-semibold text-[#416B8A] hover:bg-[#F7F6F2]"
              >
                Enter as Apprentice
              </Link>
              <Link
                to="/library"
                className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-4 py-2.5 text-sm font-semibold text-[#172536] hover:bg-[#E7E5DF]/50"
              >
                Browse Knowledge Library
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-[#E7E5DF] bg-[#F7F6F2] p-5 lg:col-span-5">
            <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-[#777B80]">
              Live Repository Snapshot
            </h3>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-[#E7E5DF] bg-white p-3">
                <dt className="text-xs text-[#777B80]">Approved Guides</dt>
                <dd className="mt-1 font-heading text-2xl font-bold text-[#172536]">
                  {diagnostics?.counts.guides_approved ?? "—"}
                </dd>
              </div>
              <div className="rounded-lg border border-[#E7E5DF] bg-white p-3">
                <dt className="text-xs text-[#777B80]">Registered Workers</dt>
                <dd className="mt-1 font-heading text-2xl font-bold text-[#172536]">
                  {diagnostics?.counts.workers ?? "—"}
                </dd>
              </div>
              <div className="rounded-lg border border-[#E7E5DF] bg-white p-3">
                <dt className="text-xs text-[#777B80]">Active Trades</dt>
                <dd className="mt-1 font-heading text-2xl font-bold text-[#172536]">
                  2 Ready
                </dd>
              </div>
              <div className="rounded-lg border border-[#E7E5DF] bg-white p-3">
                <dt className="text-xs text-[#777B80]">Local Mode</dt>
                <dd className="mt-1 text-sm font-semibold text-[#374B39]">
                  Zero API Keys
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section aria-labelledby="workflow-heading" className="space-y-4">
        <h2 id="workflow-heading" className="font-heading text-xl font-bold text-[#172536]">
          How the Four-Step Workflow Works
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {FOUR_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-[#E7E5DF] bg-white p-5 shadow-sm"
            >
              <span className="font-heading text-xs font-bold tracking-widest text-[#416B8A]">
                STEP {item.step}
              </span>
              <h3 className="mt-2 font-heading text-base font-bold text-[#172536]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#777B80]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Choose Your Entry Path
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4">
              <div className="font-heading text-base font-bold text-[#172536]">
                Master Mechanic / Senior Technician
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#777B80]">
                Record diagnostic experience, edit structured guides, and review safety steps
                before apprentice release.
              </p>
              <Link
                to="/master"
                onClick={() => setRoleMode("master")}
                className="mt-3 inline-block text-xs font-semibold text-[#416B8A] hover:underline"
              >
                Open Master Dashboard →
              </Link>
            </div>

            <div className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-4">
              <div className="font-heading text-base font-bold text-[#172536]">
                Apprentice Learner
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#777B80]">
                Search approved procedures, inspect required tools and safety precautions, and ask
                grounded questions.
              </p>
              <Link
                to="/apprentice"
                onClick={() => setRoleMode("apprentice")}
                className="mt-3 inline-block text-xs font-semibold text-[#416B8A] hover:underline"
              >
                Open Apprentice Dashboard →
              </Link>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-bold text-[#172536]">
              Supported Languages Overview
            </h2>
            <Link to="/language" className="text-xs font-semibold text-[#416B8A] hover:underline">
              Configure language →
            </Link>
          </div>
          <p className="mt-1 text-xs text-[#777B80]">
            Honest script and capture readiness across Indian workshop languages.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {LANGUAGE_CAPABILITIES.map((lang) => (
              <div
                key={lang.code}
                className="rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-[#172536]">{lang.name}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      lang.supportTier === "primary"
                        ? "bg-[#758777]/20 text-[#374B39]"
                        : "bg-[#E7E5DF] text-[#777B80]"
                    }`}
                  >
                    {lang.supportTier === "primary" ? "Primary" : "Partial"}
                  </span>
                </div>
                <div className={`mt-1 text-sm font-medium text-[#172536] ${lang.code === "te" ? "telugu-text" : ""}`}>
                  {lang.nativeName}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </AppShell>
  );
}
