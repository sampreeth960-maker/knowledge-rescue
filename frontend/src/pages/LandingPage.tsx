import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SiteFooter, SiteHeader } from "../components/SiteChrome";
import {
  KnowledgeDialSvg,
  KnowledgeVaultMark,
  MarkedHeadline,
  PointerGlowCard,
  ResourceCoverArt,
  TealLabel,
} from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  gsap.registerPlugin(ScrollTrigger);
}

const ArrowRight: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const Check: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M5 12.5 9.5 17 19 7" />
  </svg>
);

const FileText: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </svg>
);

const Mic: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8" />
  </svg>
);

const ShieldCheck: React.FC<{ className?: string }> = ({ className = "h-4 w-4" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3l7 3v5c0 4.9-3 8.9-7 10-4-1.1-7-5.1-7-10V6l7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

const Wrench: React.FC<{ className?: string }> = ({ className = "h-3.5 w-3.5" }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M14.7 6.3a4.5 4.5 0 0 0-5.4 6.2L3.5 18.3a1.5 1.5 0 1 0 2.2 2.2l5.8-5.8a4.5 4.5 0 0 0 6.2-5.4l-2.4 2.4-2.8-.6-.6-2.8 2.4-2.4Z" />
  </svg>
);

const FOUR_STEPS = [
  {
    step: "01",
    title: "Capture from Masters",
    description:
      "Conduct structured voice-first or typed workshop interviews with experienced mechanics, electricians, carpenters, plumbers, and welders.",
    detailTitle: "Guided Five-Trade Knowledge Capture",
    detailSummary:
      "Worker trade profiles automatically configure adaptive follow-up questions, equipment terminology, and critical hazard checks.",
    points: [
      "Records voice transcripts or typed statements locally",
      "Tracks known, missing, unclear, and conflicting facts",
      "Flags high-risk electrical or hot-work symptoms immediately",
    ],
  },
  {
    step: "02",
    title: "Review Original Transcripts",
    description:
      "Inspect and refine answers while preserving the master worker's original phrasing and context.",
    detailTitle: "Side-by-Side Provenance Preservation",
    detailSummary:
      "Every edit keeps the original captured worker statement intact alongside corrected answers so technical accuracy never erases voice history.",
    points: [
      "Immutable original statement preserved on every correction",
      "Deterministic local generation without external AI guesswork",
      "Supports six Indian workshop languages cleanly",
    ],
  },
  {
    step: "03",
    title: "Verify & Approve Safely",
    description:
      "Check tools, safety precautions, and trade sign-offs—including qualified electrical review—before publishing.",
    detailTitle: "Role-Gated Checklist & A4 PDF Archiving",
    detailSummary:
      "Guides require explicit verification checklists and role-authorized approval before apprentices ever see them or generate clean ReportLab A4 references.",
    points: [
      "Distinguishes unconfirmed hypotheses from verified findings",
      "Enforces qualified Electrician Reviewer approval for Electrical Work",
      "Generates SHA-256 verified A4 PDFs stored persistently on disk",
    ],
  },
  {
    step: "04",
    title: "Guide the Next Generation",
    description:
      "Apprentices search and ask questions exclusively against verified, approved guides with zero unverified guessing.",
    detailTitle: "Grounded Apprentice Assistant",
    detailSummary:
      "Retrieves answers strictly from approved revisions with direct source guide citations—or refuses transparently when no approved guide matches.",
    points: [
      "Zero external LLM hallucinations or invented tolerances",
      "Voice playback and dictated queries with honest locale checks",
      "Saves inquiry history separately without polluting guide library",
    ],
  },
];

type PreviewTab = "overview" | "trades" | "activity";

export function LandingPage() {
  const navigate = useNavigate();
  const {
    authUser,
    round2DemoAccess,
    enterDemoRole,
    setRoleMode,
    setSelectedTradeSlug,
    diagnostics,
    trades,
  } = useAppContext();
  const activeTrades = trades.filter((t) => t.is_active);
  const activeTradesCount = activeTrades.length;
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("overview");

  const rootRef = useRef<HTMLDivElement | null>(null);
  const deviceTiltRef = useRef<HTMLDivElement | null>(null);
  const dialRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      return;
    }

    const ctx = gsap.context(() => {
      if (deviceTiltRef.current) {
        gsap.fromTo(
          deviceTiltRef.current,
          { rotateX: 5, y: 18 },
          {
            rotateX: 0,
            y: 0,
            duration: 0.9,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      }

      if (dialRef.current) {
        gsap.to(dialRef.current, {
          rotate: 22,
          ease: "none",
          scrollTrigger: {
            trigger: dialRef.current,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        });
      }

      root.querySelectorAll(".kr-stat-rule").forEach((ruleEl) => {
        gsap.from(ruleEl, {
          scaleX: 0,
          duration: 0.7,
          ease: "power2.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: ruleEl,
            start: "top 92%",
            once: true,
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, []);

  const currentStep = FOUR_STEPS[activeStepIdx] ?? FOUR_STEPS[0];

  const totalGuides = diagnostics?.counts.guides_total ?? 0;
  const approvedGuides = diagnostics?.counts.guides_approved ?? 0;
  const verifiedGuides = diagnostics?.counts.guides_verified ?? 0;
  const interviewsTotal = diagnostics?.counts.interview_sessions ?? 0;
  const workersTotal = diagnostics?.counts.workers ?? 0;
  const workshopsTotal = diagnostics?.counts.workshops ?? 0;
  const draftOrPending = Math.max(0, totalGuides - approvedGuides);

  const barSum = Math.max(1, approvedGuides + draftOrPending + interviewsTotal);
  const pctApproved =
    totalGuides === 0 && interviewsTotal === 0 ? 50 : Math.round((approvedGuides / barSum) * 100);
  const pctPending =
    totalGuides === 0 && interviewsTotal === 0 ? 25 : Math.round((draftOrPending / barSum) * 100);
  const pctInterviews = Math.max(0, 100 - pctApproved - pctPending);

  const handleStartCapture = async () => {
    setRoleMode("master");
    if (authUser) {
      navigate("/master/record");
      return;
    }
    if (round2DemoAccess) {
      try {
        await enterDemoRole("master");
      } catch {
        // Navigate directly even if demo session call fails
      }
      navigate("/master/record");
      return;
    }
    navigate("/login?next=%2Fmaster%2Frecord");
  };

  const handleAskAssistant = async () => {
    setRoleMode("apprentice");
    if (authUser) {
      navigate("/apprentice/assistant");
      return;
    }
    if (round2DemoAccess) {
      try {
        await enterDemoRole("apprentice");
      } catch {
        // Navigate directly even if demo session call fails
      }
      navigate("/apprentice/assistant");
      return;
    }
    navigate("/login?next=%2Fapprentice%2Fassistant");
  };

  return (
    <div ref={rootRef} className="kr-shell-root flex min-h-screen flex-col">
      <SiteHeader variant="landing" />

      {/* Teal Treasury Architectural Grid + Lilac Radial Glow Hero */}
      <section className="kr-hero-stage border-b border-[#e2e0d6] pb-16 pt-12 sm:pb-24 sm:pt-16">
        <div className="kr-hero-glow" aria-hidden="true" />
        <div className="kr-hero-grid" aria-hidden="true" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mx-auto max-w-4xl text-center">
            <TealLabel className="mx-auto justify-center">
              {activeTradesCount || 5} Active Trades · Multilingual · Local-First Storage
            </TealLabel>

            <h1 className="kr-h1 mt-5">
              <MarkedHeadline text="Preserving *Experience.* Empowering the *Next Generation.*" />
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-[15.5px] leading-relaxed text-[#66726f] sm:text-[17px]">
              Structured voice interviews, transcript verification, role-gated electrical approval,
              and printable A4 manuals—built so real workshop knowledge survives intact.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => void handleStartCapture()}
                className="kr-btn kr-btn-dark"
              >
                <Mic className="h-4 w-4" />
                Start Knowledge Capture
              </button>
              <button
                type="button"
                onClick={() => void handleAskAssistant()}
                className="kr-btn kr-btn-lilac"
              >
                Ask Apprentice Assistant
                <ArrowRight className="h-4 w-4" />
              </button>
              {!round2DemoAccess && (
                <Link to="/login" className="kr-btn kr-btn-ghost">
                  {authUser ? "Switch Account" : "Sign In"}
                </Link>
              )}
            </div>
          </div>

          {/* Teal Treasury Dark-Bezel Interactive Workbench Showcase */}
          <div className="relative mx-auto mt-12 max-w-5xl" style={{ perspective: "1800px" }}>
            <div className="pointer-events-none absolute -left-24 bottom-8 z-20 hidden w-52 rounded-2xl border border-white/10 bg-[#0c2f35] p-4 text-[#eef2ec] shadow-krFloat xl:block">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#93aaa6]">
                <span>Voice Pipeline</span>
                <span className="rounded-full bg-[#2f7d57]/25 px-2 py-0.5 font-medium text-[#7ddca8]">
                  Live Ready
                </span>
              </div>
              <div className="mt-2 text-sm font-medium">Adaptive Follow-Ups</div>
              <p className="mt-1 text-xs leading-relaxed text-[#93aaa6]">
                Missing facts &amp; conflict detection across 6 languages.
              </p>
            </div>

            <div className="pointer-events-none absolute -right-24 top-28 z-20 hidden w-52 rounded-2xl border border-white/10 bg-[#0c2f35] p-4 text-[#eef2ec] shadow-krFloat xl:block">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#93aaa6]">
                <span>Safety Verification</span>
                <span className="rounded-full bg-[#a8963f]/25 px-2 py-0.5 font-medium text-[#dfd07a]">
                  Role-Gated
                </span>
              </div>
              <div className="mt-2 text-sm font-medium">Approved Corpus Only</div>
              <p className="mt-1 text-xs leading-relaxed text-[#93aaa6]">
                Drafts and unverified notes never reach apprentices.
              </p>
            </div>

            <div ref={deviceTiltRef} className="kr-device-bezel">
              <div className="kr-device-screen">
                <div className="grid min-h-[380px] md:grid-cols-[210px_minmax(0,1fr)]">
                  <div className="hidden flex-col justify-between border-r border-[#e2e0d6] bg-[#faf9f6] p-4 md:flex">
                    <div>
                      <div className="flex items-center gap-2 pb-4">
                        <KnowledgeVaultMark size={24} />
                        <span className="text-xs font-semibold tracking-tight text-[#10292d]">
                          Workshop Vault
                        </span>
                      </div>
                      <div className="space-y-1">
                        {[
                          { id: "overview" as const, label: "Overview" },
                          { id: "trades" as const, label: "Five Skilled Trades" },
                          { id: "activity" as const, label: "Repository Health" },
                        ].map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setPreviewTab(item.id)}
                            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition ${
                              previewTab === item.id
                                ? "bg-[#0f3238] text-white"
                                : "text-[#66726f] hover:bg-white hover:text-[#10292d]"
                            }`}
                          >
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e2e0d6] bg-white p-3">
                      <div className="text-[10.5px] font-medium text-[#66726f]">Database Mode</div>
                      <div className="mt-1 text-xs font-semibold text-[#10292d]">
                        {totalGuides === 0
                          ? "Clean Production State"
                          : `${totalGuides} Stored Guides`}
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-col justify-between p-5 sm:p-6">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e0d6] pb-4">
                        <div>
                          <div className="text-xs font-medium text-[#66726f]">
                            Workshop Preservation Ledger
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-baseline gap-2.5">
                            <span className="kr-tabular text-2xl font-medium tracking-tight text-[#10292d] sm:text-3xl">
                              {approvedGuides} Approved
                            </span>
                            <span className="text-xs text-[#66726f]">
                              of {totalGuides} documented workshop guide
                              {totalGuides === 1 ? "" : "s"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 rounded-full border border-[#e2e0d6] bg-[#f5f4ee] p-1">
                          {(["overview", "trades", "activity"] as const).map((tab) => (
                            <button
                              key={tab}
                              type="button"
                              onClick={() => setPreviewTab(tab)}
                              className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                                previewTab === tab
                                  ? "bg-white text-[#10292d] shadow-krSoft"
                                  : "text-[#66726f] hover:text-[#10292d]"
                              }`}
                            >
                              {tab}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#66726f]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-[#0f3238]" />
                            Approved Guides ({approvedGuides})
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-[#a8963f]" />
                            Draft / Pending Review ({draftOrPending})
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-[#a9a2ee]" />
                            Interviews ({interviewsTotal})
                          </span>
                        </div>
                        <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-[#f5f4ee]">
                          <div
                            style={{ width: `${pctApproved}%` }}
                            className="bg-[#0f3238] transition-all duration-500"
                          />
                          <div
                            style={{ width: `${pctPending}%` }}
                            className="bg-[#a8963f] transition-all duration-500"
                          />
                          <div
                            style={{ width: `${pctInterviews}%` }}
                            className="bg-[#a9a2ee] transition-all duration-500"
                          />
                        </div>
                      </div>

                      {previewTab === "overview" && (
                        <>
                          <div className="mt-5 grid gap-3 sm:grid-cols-3">
                            <div className="rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-3.5">
                              <div className="text-[11px] font-medium text-[#66726f]">
                                Active Trades
                              </div>
                              <div className="kr-tabular mt-1 text-xl font-medium text-[#10292d]">
                                {activeTradesCount || 5} Operational
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#2f7d57]">
                                Full trade prompt engines
                              </div>
                            </div>
                            <div className="rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-3.5">
                              <div className="text-[11px] font-medium text-[#66726f]">
                                Recorded Interviews
                              </div>
                              <div className="kr-tabular mt-1 text-xl font-medium text-[#10292d]">
                                {interviewsTotal}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#66726f]">
                                Adaptive Q&amp;A sessions
                              </div>
                            </div>
                            <div className="rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-3.5">
                              <div className="text-[11px] font-medium text-[#66726f]">
                                Verified Guides
                              </div>
                              <div className="kr-tabular mt-1 text-xl font-medium text-[#10292d]">
                                {verifiedGuides}
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#66726f]">
                                Checklist &amp; reviewer verified
                              </div>
                            </div>
                          </div>

                          <div className="mt-5 divide-y divide-[#e2e0d6] rounded-xl border border-[#e2e0d6]">
                            {(activeTrades.length > 0
                              ? activeTrades.slice(0, 4)
                              : [
                                  {
                                    id: 1,
                                    name: "Motorcycle Mechanics",
                                    slug: "motorcycle-mechanics",
                                    pilot_status: "active_pilot",
                                    default_prompts: [],
                                  },
                                  {
                                    id: 2,
                                    name: "Electrical Work",
                                    slug: "electrical-work",
                                    pilot_status: "active",
                                    default_prompts: [],
                                  },
                                  {
                                    id: 3,
                                    name: "Carpentry",
                                    slug: "carpentry",
                                    pilot_status: "active",
                                    default_prompts: [],
                                  },
                                  {
                                    id: 4,
                                    name: "Plumbing",
                                    slug: "plumbing",
                                    pilot_status: "active",
                                    default_prompts: [],
                                  },
                                ]
                            ).map((t) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                              >
                                <div className="flex items-center gap-2.5">
                                  <Wrench className="h-3.5 w-3.5 text-[#0f3238]" />
                                  <span className="font-medium text-[#10292d]">{t.name}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-[11px] text-[#66726f]">
                                    {t.default_prompts.length > 0
                                      ? `${t.default_prompts.length} prompts`
                                      : "Ready"}
                                  </span>
                                  <span className="rounded-full bg-[#2f7d57]/12 px-2 py-0.5 text-[10.5px] font-medium text-[#2f7d57]">
                                    Operational
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}

                      {previewTab === "trades" && (
                        <div className="mt-5 divide-y divide-[#e2e0d6] rounded-xl border border-[#e2e0d6]">
                          {(activeTrades.length > 0 ? activeTrades : trades).map((t) => (
                            <div
                              key={t.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                            >
                              <div>
                                <div className="font-medium text-[#10292d]">{t.name}</div>
                                <div className="text-[11px] text-[#66726f]">{t.description}</div>
                              </div>
                              <Link
                                to="/trade"
                                onClick={() => setSelectedTradeSlug(t.slug)}
                                className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-3 py-1 text-[11px] font-medium text-[#0f3238] hover:border-[#0f3238]"
                              >
                                Inspect
                              </Link>
                            </div>
                          ))}
                        </div>
                      )}

                      {previewTab === "activity" && (
                        <div className="mt-5 grid gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-4 text-xs">
                            <div className="font-medium text-[#66726f]">Registered Workers</div>
                            <div className="kr-tabular mt-1 text-2xl font-medium text-[#10292d]">
                              {workersTotal}
                            </div>
                            <p className="mt-1 text-[11px] text-[#66726f]">
                              Clean repository without fabricated demo accounts.
                            </p>
                          </div>
                          <div className="rounded-xl border border-[#e2e0d6] bg-[#faf9f6] p-4 text-xs">
                            <div className="font-medium text-[#66726f]">Workshop Centers</div>
                            <div className="kr-tabular mt-1 text-2xl font-medium text-[#10292d]">
                              {workshopsTotal}
                            </div>
                            <p className="mt-1 text-[11px] text-[#66726f]">
                              SQLite &amp; ReportLab A4 archive ready locally.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e2e0d6] pt-3 text-[11px] text-[#66726f]">
                      <span>Local SQLite &amp; persistent PDF archive</span>
                      <Link
                        to={authUser || round2DemoAccess ? "/master" : "/login?next=%2Fmaster"}
                        className="font-medium text-[#0f3238] underline decoration-[#e2e0d6] underline-offset-4 hover:decoration-[#0f3238]"
                      >
                        Go to Master Workbench →
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Benefits / Statement Split Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="kr-split">
          <div>
            <TealLabel>Why Knowledge Rescue</TealLabel>
          </div>
          <div>
            <h2 className="kr-h2 max-w-3xl">
              <MarkedHeadline text="Senior technicians hold decades of *unwritten* diagnostic judgment." />
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#66726f]">
              Most trade knowledge disappears when master mechanics, electricians, plumbers,
              carpenters, and welders retire. Knowledge Rescue turns spoken repair stories into
              verified workshop guides that apprentices can trust safely.
            </p>

            <div className="mt-12 grid gap-8 sm:grid-cols-3">
              <div>
                <div className="kr-stat-rule mb-4" />
                <div className="kr-tabular text-3xl font-medium tracking-tight text-[#10292d]">
                  {activeTradesCount || 5} Trades
                </div>
                <p className="mt-1.5 text-sm text-[#66726f]">
                  Full adaptive question engines across mechanical, electrical, carpentry, plumbing,
                  and welding.
                </p>
              </div>
              <div>
                <div className="kr-stat-rule mb-4" />
                <div className="kr-tabular text-3xl font-medium tracking-tight text-[#10292d]">
                  100% Grounded
                </div>
                <p className="mt-1.5 text-sm text-[#66726f]">
                  Apprentices receive answers backed strictly by peer-reviewed, approved guides—never
                  fabricated guesses.
                </p>
              </div>
              <div>
                <div className="kr-stat-rule mb-4" />
                <div className="kr-tabular text-3xl font-medium tracking-tight text-[#10292d]">
                  6 Languages
                </div>
                <p className="mt-1.5 text-sm text-[#66726f]">
                  Capture in native Indian workshop languages with transparent browser voice
                  capability checks.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Deep Teal Four-Step Workflow Block */}
      <section id="workflow" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
        <div className="kr-deep p-6 sm:p-10 lg:p-12">
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-6 border-b border-white/10 pb-8">
            <div className="max-w-2xl">
              <TealLabel dark>Structured Pipeline</TealLabel>
              <h2 className="kr-h2 mt-3 text-[#eef2ec]">How the Four-Step Workflow Works</h2>
              <p className="mt-3 text-sm leading-relaxed text-[#93aaa6] sm:text-base">
                Every guide follows an auditable path from spoken workshop experience to verified A4
                reference manual.
              </p>
            </div>
            <div ref={dialRef} className="hidden h-28 w-28 shrink-0 md:block">
              <KnowledgeDialSvg className="h-full w-full" />
            </div>
          </div>

          <div className="relative z-10 mt-8 grid gap-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
            <div className="space-y-2.5">
              {FOUR_STEPS.map((item, idx) => {
                const isSelected = idx === activeStepIdx;
                return (
                  <button
                    key={item.step}
                    type="button"
                    onClick={() => setActiveStepIdx(idx)}
                    className={`w-full rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? "border-[#cfc070]/55 bg-white/10"
                        : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-medium text-[#cfc070]">
                        Step {item.step}
                      </span>
                      <span className="text-xs text-[#93aaa6]">
                        {isSelected ? "Active" : "View"}
                      </span>
                    </div>
                    <div className="mt-1 text-base font-medium text-[#eef2ec]">{item.title}</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#93aaa6]">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-white/12 bg-[#082227]/90 p-6 sm:p-7">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-[#cdc8f6]">
                  Stage {currentStep.step} Detail
                </div>
                <h3 className="mt-4 text-2xl font-medium tracking-tight text-[#eef2ec]">
                  {currentStep.detailTitle}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#93aaa6]">
                  {currentStep.detailSummary}
                </p>

                <ul className="mt-6 space-y-3 border-t border-white/10 pt-5">
                  {currentStep.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-3 text-sm text-[#eef2ec]">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#cfc070]/20 text-[#cfc070]">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 flex flex-wrap gap-3 border-t border-white/10 pt-5">
                <button type="button" onClick={handleStartCapture} className="kr-btn kr-btn-lilac">
                  Open New Recording
                </button>
                <Link
                  to="/library"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-white/20 px-5 text-sm font-medium text-[#eef2ec] transition hover:bg-white/10"
                >
                  Browse Library
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two-Tone Teal Treasury Capability Cards + Live Five Trades Section */}
      <section id="trades" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <TealLabel>Five Operational Trades</TealLabel>
            <h2 className="kr-h2 mt-2">
              <MarkedHeadline text="Built for the *workshop floor.*" />
            </h2>
          </div>
          <Link to="/trade" className="kr-btn kr-btn-ghost">
            Configure Trade Profile
          </Link>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={handleStartCapture}
            className="kr-res-card group text-left"
          >
            <div className="h-44 w-full border-b border-[#e2e0d6]">
              <ResourceCoverArt variant="voice" />
            </div>
            <div className="flex w-full flex-1 flex-col justify-between bg-[#0c2f35] p-5 text-[#eef2ec]">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#cfc070]">
                  Capture
                </div>
                <div className="mt-1 text-base font-medium">Adaptive Voice Interviews</div>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#93aaa6] group-hover:text-[#eef2ec]">
                <span>Start interview</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleAskAssistant}
            className="kr-res-card group text-left"
          >
            <div className="h-44 w-full border-b border-[#e2e0d6]">
              <ResourceCoverArt variant="safety" />
            </div>
            <div className="flex w-full flex-1 flex-col justify-between bg-[#0c2f35] p-5 text-[#eef2ec]">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#cfc070]">
                  Verification
                </div>
                <div className="mt-1 text-base font-medium">Safety-First Apprentice Search</div>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#93aaa6] group-hover:text-[#eef2ec]">
                <span>Ask assistant</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </div>
          </button>

          <Link to="/trade" className="kr-res-card group">
            <div className="h-44 border-b border-[#e2e0d6]">
              <ResourceCoverArt variant="library" />
            </div>
            <div className="flex flex-1 flex-col justify-between bg-[#0c2f35] p-5 text-[#eef2ec]">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#cfc070]">
                  Trades
                </div>
                <div className="mt-1 text-base font-medium">Five Operational Trades</div>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#93aaa6] group-hover:text-[#eef2ec]">
                <span>Explore trades</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </div>
          </Link>

          <Link to="/library" className="kr-res-card group">
            <div className="h-44 border-b border-[#e2e0d6]">
              <ResourceCoverArt variant="pdf" />
            </div>
            <div className="flex flex-1 flex-col justify-between bg-[#0c2f35] p-5 text-[#eef2ec]">
              <div>
                <div className="text-[11px] font-medium uppercase tracking-wider text-[#cfc070]">
                  Archive
                </div>
                <div className="mt-1 text-base font-medium">Printable A4 Workshop PDFs</div>
              </div>
              <div className="mt-4 inline-flex items-center gap-1.5 text-xs text-[#93aaa6] group-hover:text-[#eef2ec]">
                <span>Browse manuals</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </div>
          </Link>
        </div>
      </section>

      {/* Honest Multilingual Support Table */}
      <section id="languages" className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
        <div className="kr-paper p-6 sm:p-8">
          <div className="kr-split">
            <div>
              <TealLabel>Multilingual Integrity</TealLabel>
              <p className="mt-2 text-xs leading-relaxed text-[#66726f]">
                Missing device speech packs are never silently masked with English audio.
              </p>
              <Link
                to="/language"
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#0f3238] underline decoration-[#e2e0d6] underline-offset-4 hover:decoration-[#0f3238]"
              >
                Inspect voice capabilities →
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {LANGUAGE_CAPABILITIES.map((lang) => (
                <div
                  key={lang.code}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#e2e0d6] bg-[#faf9f6] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#10292d]">{lang.name}</div>
                    <div
                      className={`text-xs text-[#66726f] ${
                        lang.code === "te" ? "telugu-text" : ""
                      }`}
                    >
                      {lang.nativeName} · <code>{lang.locale}</code>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      lang.supportTier === "primary"
                        ? "bg-[#2f7d57]/12 text-[#2f7d57]"
                        : "bg-[#e2e0d6]/70 text-[#66726f]"
                    }`}
                  >
                    {lang.supportTier === "primary" ? "Primary" : "Partial"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Pointer-Lit Pastel Glow CTA Section */}
      <section className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:pb-24">
        <PointerGlowCard className="p-8 text-center sm:p-14">
          <TealLabel className="mx-auto justify-center">Get Started</TealLabel>
          <h2 className="kr-h2 mx-auto mt-4 max-w-2xl">
            <MarkedHeadline text="Built to *preserve* skilled trade mastery." />
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#66726f] sm:text-base">
            {round2DemoAccess
              ? "Choose Master View to capture craft knowledge or Apprentice View to browse verified workshop guides."
              : "Sign in with a verified Master Reviewer or Apprentice account, or browse approved guides in the workshop library."}
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={round2DemoAccess || authUser ? "/master" : "/login"}
              className="kr-btn kr-btn-dark"
            >
              <ShieldCheck className="h-4 w-4" />
              {round2DemoAccess || authUser ? "Open Master Workbench" : "Sign In"}
            </Link>
            <Link to="/library" className="kr-btn kr-btn-ghost">
              <FileText className="h-4 w-4" />
              Open Knowledge Library
            </Link>
          </div>
        </PointerGlowCard>
      </section>

      <SiteFooter />
    </div>
  );
}
