import { FormEvent, useEffect, useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { apiClient, DemoAccountInfo, WorkerRole } from "../api/client";
import { AppShell } from "../components/AppShell";
import { ApprenticeRegistrationPanel } from "../components/ApprenticeRegistrationPanel";
import { PointerGlowCard, TealLabel } from "../components/TealPrimitives";
import { useAppContext } from "../context/AppContext";

/**
 * Temporary Round 2 presentation toggle:
 * Public Apprentice self-registration UI is hidden until Round 3.
 * Authorized Master / Reviewer provisioning and backend `/api/auth/register` remain intact.
 * Flip to `true` in Round 3 to restore Open Enrollment & public registration cleanly.
 */
export const ENABLE_PUBLIC_APPRENTICE_REGISTRATION = false;

function deriveApprenticeRoleForTrade(tradeSlug?: string): WorkerRole {
  if (tradeSlug === "electrical-work") return "apprentice_electrician";
  if (tradeSlug === "motorcycle-mechanics") return "apprentice_mechanic";
  return "apprentice";
}

function formatRoleLabel(role: string): string {
  return role
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function resolveSafeRedirect(nextParam: string | null, isApprentice: boolean): string | null {
  if (!nextParam || !nextParam.startsWith("/")) return null;
  if (isApprentice && nextParam.startsWith("/master")) {
    return "/apprentice/assistant";
  }
  return nextParam;
}

export function RoleSelectionPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextRoute = searchParams.get("next");

  const {
    loading: foundationLoading,
    authUser,
    round2DemoAccess,
    loginWithPin,
    logoutSession,
    roleMode,
    setRoleMode,
    trades,
    languages,
    workshops,
    workers,
    activeWorkerId,
    setActiveWorkerId,
    activeTrade,
    refreshFoundationData,
    setNotification,
  } = useAppContext();

  const [loginUsername, setLoginUsername] = useState("");
  const [loginPin, setLoginPin] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [demoAccounts, setDemoAccounts] = useState<DemoAccountInfo[]>([]);
  const [demoNotice, setDemoNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState("");
  const [regUsername, setRegUsername] = useState("");
  const [regPin, setRegPin] = useState("");
  const [roleChoice, setRoleChoice] = useState<WorkerRole>("apprentice_mechanic");
  const [tradeId, setTradeId] = useState<number>(activeTrade?.id ?? 1);
  const [workshopId, setWorkshopId] = useState<string>("");
  const [languageCode, setLanguageCode] = useState("en");
  const [yearsExperience, setYearsExperience] = useState("1");
  const [specialization, setSpecialization] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeTrades = trades.filter((t) => t.is_active);
  const selectedTrade =
    activeTrades.find((t) => t.id === tradeId) ?? activeTrade ?? activeTrades[0];
  const canProvisionSenior =
    authUser?.auth_role === "master_mechanic" || authUser?.auth_role === "electrician_reviewer";
  const isApprenticeLocked = authUser?.auth_role === "apprentice";

  useEffect(() => {
    if (activeTrade && !trades.some((t) => t.id === tradeId && t.is_active)) {
      setTradeId(activeTrade.id);
    }
  }, [activeTrade, trades, tradeId]);

  useEffect(() => {
    if (!canProvisionSenior) {
      setRoleChoice(deriveApprenticeRoleForTrade(selectedTrade?.slug));
    }
  }, [canProvisionSenior, selectedTrade?.slug]);

  useEffect(() => {
    if (round2DemoAccess || typeof apiClient.getDemoAccounts !== "function") return;
    let active = true;
    apiClient
      .getDemoAccounts()
      .then((res) => {
        if (!active) return;
        const allowed = (res?.accounts ?? []).filter(
          (acct) =>
            (acct.username === "demo_master" || acct.username === "demo_apprentice") &&
            acct.auth_role !== "electrician_reviewer"
        );
        setDemoAccounts(allowed.slice(0, 2));
        if (res?.limitation_notice) {
          setDemoNotice(res.limitation_notice);
        }
      })
      .catch(() => {
        // Keep demo panel hidden if unavailable
      });
    return () => {
      active = false;
    };
  }, [round2DemoAccess]);

  const handleSelectView = (mode: "master" | "apprentice") => {
    setRoleMode(mode);
    if (mode === "master" && canProvisionSenior) {
      setRoleChoice(
        authUser?.auth_role === "electrician_reviewer"
          ? "experienced_electrician"
          : "master_mechanic"
      );
      setYearsExperience("10");
    } else {
      setRoleChoice(deriveApprenticeRoleForTrade(selectedTrade?.slug));
      setYearsExperience("1");
    }
  };

  const handleFillDemoAccount = (acct: DemoAccountInfo) => {
    setAuthError(null);
    setLoginUsername(acct.username);
    setLoginPin(acct.evaluation_pin ?? "");
    setNotification(
      `Filled evaluation credentials for ${acct.username}. Review the details and click Sign In.`
    );
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const user = await loginWithPin(loginUsername.trim(), loginPin);
      setLoginPin("");
      setNotification(
        `Signed in as ${user.full_name} (${formatRoleLabel(user.auth_role)}).`
      );
      const target = resolveSafeRedirect(nextRoute, user.auth_role === "apprentice");
      if (target) {
        navigate(target);
      } else if (user.is_demo) {
        navigate(user.auth_role === "apprentice" ? "/apprentice" : "/master");
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleCreateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError("Please enter a full name (at least 2 characters).");
      return;
    }
    if (regUsername.trim().length < 3 || regPin.trim().length < 4) {
      setFormError("Please enter a username (3+ characters) and account PIN (4+ characters).");
      return;
    }

    const effectiveTradeId = Number(selectedTrade?.id ?? tradeId ?? 1);
    const derivedPublicRole = deriveApprenticeRoleForTrade(selectedTrade?.slug);
    const effectiveRole: WorkerRole = canProvisionSenior ? roleChoice : derivedPublicRole;
    const isPrivilegedRole = canProvisionSenior && !effectiveRole.includes("apprentice");

    setSubmitting(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        username: regUsername.trim().toLowerCase(),
        pin: regPin,
        role: effectiveRole,
        trade_id: effectiveTradeId,
        workshop_id: workshopId ? Number(workshopId) : null,
        preferred_language_code: languageCode,
        years_experience: Math.max(0, Number(yearsExperience) || 0),
        specialization: specialization.trim(),
      };

      if (isPrivilegedRole) {
        const provisioned = await apiClient.provisionAccount(payload);
        await refreshFoundationData();
        setNotification(
          `Provisioned ${formatRoleLabel(provisioned.role)} account "${provisioned.full_name}".`
        );
      } else {
        const resp = await apiClient.registerAccount(payload);
        await refreshFoundationData();
        setActiveWorkerId(resp.user.worker_id);
        setRoleMode(resp.user.auth_role === "apprentice" ? "apprentice" : "master");
        setNotification(`Registered and signed in as "${resp.user.full_name}".`);
        const target = resolveSafeRedirect(nextRoute, resp.user.auth_role === "apprentice");
        navigate(target ?? "/trade");
      }

      setFullName("");
      setRegUsername("");
      setRegPin("");
      setSpecialization("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create worker account.");
    } finally {
      setSubmitting(false);
    }
  };

  if (round2DemoAccess) {
    return <Navigate to="/master" replace />;
  }

  if (foundationLoading && !authUser) {
    return (
      <AppShell
        title="Welcome to Knowledge Rescue"
        eyebrow="Identity, Roles & Workshop Onboarding"
        subtitle="Preserving practical knowledge. Empowering the next generation."
        breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Sign In" }]}
      >
        <div className="flex min-h-[320px] items-center justify-center">
          <div className="kr-paper w-full max-w-[640px] p-8 text-center text-sm text-[#66726f]">
            Loading workspace access options...
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      title="Welcome to Knowledge Rescue"
      eyebrow="Identity, Roles & Workshop Onboarding"
      subtitle="Preserving practical knowledge. Empowering the next generation."
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Sign In" }]}
    >
      {nextRoute && !authUser && (
        <div
          role="status"
          className="kr-paper flex flex-wrap items-center justify-between gap-3 border-[#8c7b33]/40 bg-[#fcfaf2] px-5 py-3.5 text-sm text-[#10292d]"
        >
          <span>
            Please sign in
            {ENABLE_PUBLIC_APPRENTICE_REGISTRATION ? " (or register as an apprentice below)" : ""}{" "}
            to continue to{" "}
            <code className="rounded bg-white px-2 py-0.5 text-xs text-[#0f3238]">
              {nextRoute}
            </code>
            .
          </span>
        </div>
      )}

      {/* Section A — Centered Verified Sign-In Card (WorkspaceSecurityPanel preserved for Round 3 restoration) */}
      <div className="flex min-h-[360px] items-center justify-center sm:min-h-[420px] sm:py-4">
        <section
          aria-labelledby="signin-heading"
          className="kr-paper flex w-full max-w-[640px] flex-col justify-between p-6 sm:p-8"
        >
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <TealLabel>Verified Access</TealLabel>
                <span className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-2.5 py-0.5 text-[11px] font-medium text-[#66726f]">
                  PIN-Protected Session
                </span>
              </div>

              {authUser && (
                <div className="flex flex-wrap items-center gap-2 rounded-full border border-[#2f7d57]/30 bg-[#2f7d57]/10 px-3.5 py-1 text-xs text-[#10292d]">
                  <span>
                    Signed in as <strong>{authUser.full_name}</strong> (
                    {formatRoleLabel(authUser.auth_role)})
                  </span>
                  <button
                    type="button"
                    onClick={() => void logoutSession()}
                    className="rounded-full border border-[#e2e0d6] bg-white px-2.5 py-0.5 text-xs font-medium text-[#10292d] hover:bg-[#faf9f6]"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>

            <h2 id="signin-heading" className="kr-h2 mt-3 !text-2xl sm:!text-3xl">
              Sign In
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#66726f]">
              Your account is protected with a personal PIN. Access to capture, review, and approve
              guides is verified securely when you sign in.
            </p>

            <form onSubmit={handleLogin} className="mt-6 space-y-4">
              {authError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-900"
                >
                  {authError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="auth-username" className="block text-xs font-medium text-[#10292d]">
                    Username
                  </label>
                  <input
                    id="auth-username"
                    type="text"
                    autoComplete="username"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="Enter your username"
                    className="kr-input mt-1.5"
                  />
                </div>

                <div className="min-w-0">
                  <label htmlFor="auth-pin" className="block text-xs font-medium text-[#10292d]">
                    Account PIN
                  </label>
                  <input
                    id="auth-pin"
                    type="password"
                    autoComplete="current-password"
                    value={loginPin}
                    onChange={(e) => setLoginPin(e.target.value)}
                    placeholder="Enter your PIN"
                    className="kr-input mt-1.5"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-[#66726f]">
                  Master and Reviewer sessions enforce role permissions automatically.
                </span>
                <button
                  type="submit"
                  disabled={authSubmitting || !loginUsername.trim() || loginPin.length < 4}
                  className="kr-btn kr-btn-dark w-full sm:w-auto"
                >
                  {authSubmitting ? "Signing In..." : "Sign In"}
                </button>
              </div>
            </form>
          </div>
        </section>
      </div>

      {/* Hackathon Demo Access — Strictly Two Evaluation-Only Accounts (Master Mechanic & Apprentice) */}
      {demoAccounts.length > 0 && (
        <section aria-labelledby="hackathon-demo-heading" className="kr-paper p-6 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e2e0d6] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <TealLabel>Evaluation Only</TealLabel>
                <span className="rounded-full border border-[#8c7b33]/40 bg-[#fcfaf2] px-2.5 py-0.5 text-[11px] font-medium text-[#8c7b33]">
                  Evaluation-Only Accounts
                </span>
              </div>
              <h2 id="hackathon-demo-heading" className="kr-h2 mt-2 !text-xl sm:!text-2xl">
                Hackathon Demo Access
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#66726f]">
                {demoNotice ||
                  "Evaluation-only demo accounts provisioned via backend security controls. Click Use Demo Account to fill Username and PIN, then click Sign In above."}
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {demoAccounts.map((acct) => {
              const isMaster = acct.auth_role !== "apprentice";
              return (
                <article
                  key={acct.username}
                  className="kr-paper-soft flex flex-col justify-between p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#10292d]">
                        {isMaster ? "Master Mechanic" : "Apprentice"}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          isMaster
                            ? "bg-[#cdc8f6]/55 text-[#1e1a44]"
                            : "bg-[#2f7d57]/12 text-[#2f7d57]"
                        }`}
                      >
                        Evaluation Only · {isMaster ? "Master View" : "Apprentice View"}
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-1 text-xs text-[#66726f]">
                      <div>
                        Username:{" "}
                        <code className="rounded bg-white px-2 py-0.5 font-mono font-medium text-[#10292d]">
                          {acct.username}
                        </code>
                      </div>
                      {acct.evaluation_pin && (
                        <div>
                          Unique PIN:{" "}
                          <code className="rounded bg-white px-2 py-0.5 font-mono font-medium text-[#0f3238]">
                            {acct.evaluation_pin}
                          </code>
                        </div>
                      )}
                      <p className="pt-1 leading-relaxed">
                        {isMaster
                          ? "Opens Master Workbench for knowledge capture, transcript review, and motorcycle guide approval."
                          : "Opens Apprentice View for studying approved guides and grounded troubleshooting assistant queries."}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#e2e0d6] pt-3.5">
                    <span className="text-[11px] text-[#66726f]">
                      Fills form only — click Sign In above
                    </span>
                    <button
                      type="button"
                      onClick={() => handleFillDemoAccount(acct)}
                      aria-label={`Use Demo Account for ${
                        isMaster ? "Master Mechanic" : "Apprentice"
                      } (${acct.username})`}
                      className={`kr-btn !min-h-[36px] !px-4 text-xs ${
                        isMaster ? "kr-btn-dark" : "kr-btn-lilac"
                      }`}
                    >
                      Use Demo Account
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Section B — Account Types */}
      <section aria-labelledby="account-types-heading" className="pt-2">
        <div className="kr-split">
          <div>
            <TealLabel>Roles &amp; Governance</TealLabel>
            <h2 id="account-types-heading" className="kr-h2 mt-2 !text-2xl sm:!text-3xl">
              Account Types
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#66726f]">
              Choose a workspace view or inspect how roles are issued across the platform.
            </p>
          </div>

          <div className="grid items-stretch gap-5 md:grid-cols-2">
            <article
              className={`kr-paper flex min-w-0 flex-col justify-between p-6 transition ${
                roleMode === "master" ? "!border-[#0f3238] ring-2 ring-[#0f3238]/12" : ""
              }`}
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-lg font-medium tracking-tight text-[#10292d]">
                    Master Mechanic / Experienced Worker
                  </h3>
                  <span className="rounded-full bg-[#cdc8f6]/55 px-2.5 py-0.5 text-[11px] font-medium text-[#1e1a44]">
                    Provisioned Access
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-sm text-[#10292d]">
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8c7b33]"
                      aria-hidden="true"
                    />
                    <span>Capture practical knowledge.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8c7b33]"
                      aria-hidden="true"
                    />
                    <span>Document repair and troubleshooting experience.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#8c7b33]"
                      aria-hidden="true"
                    />
                    <span>Review and approve eligible knowledge guides.</span>
                  </li>
                </ul>

                <p className="mt-4 text-xs leading-relaxed text-[#66726f]">
                  Master Mechanic and Electrician Reviewer accounts require authorized provisioning
                  and are not available through public self-registration.
                </p>
              </div>

              <div className="mt-5 border-t border-[#e2e0d6] pt-4">
                <button
                  type="button"
                  disabled={isApprenticeLocked}
                  onClick={() => handleSelectView("master")}
                  className={`kr-btn w-full ${
                    roleMode === "master" ? "kr-btn-dark" : "kr-btn-ghost"
                  }`}
                >
                  {roleMode === "master" ? "Master View Active" : "Select Master View"}
                </button>
              </div>
            </article>

            <article
              className={`kr-paper flex min-w-0 flex-col justify-between p-6 transition ${
                roleMode === "apprentice" ? "!border-[#0f3238] ring-2 ring-[#0f3238]/12" : ""
              }`}
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-lg font-medium tracking-tight text-[#10292d]">Apprentice</h3>
                  <span className="rounded-full bg-[#2f7d57]/12 px-2.5 py-0.5 text-[11px] font-medium text-[#2f7d57]">
                    {ENABLE_PUBLIC_APPRENTICE_REGISTRATION
                      ? "Public Registration"
                      : "Apprentice Access"}
                  </span>
                </div>

                <ul className="mt-4 space-y-2 text-sm text-[#10292d]">
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f7d57]"
                      aria-hidden="true"
                    />
                    <span>Learn from approved knowledge guides.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f7d57]"
                      aria-hidden="true"
                    />
                    <span>Ask questions using voice or text.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#2f7d57]"
                      aria-hidden="true"
                    />
                    <span>Access documented procedures and safety warnings.</span>
                  </li>
                </ul>

                <p className="mt-4 text-xs leading-relaxed text-[#66726f]">
                  {ENABLE_PUBLIC_APPRENTICE_REGISTRATION
                    ? "Apprentices can register directly below to study approved workshop guides and ask questions safely."
                    : "Apprentices study approved workshop guides and ask questions safely once signed in above."}
                </p>
              </div>

              <div className="mt-5 border-t border-[#e2e0d6] pt-4">
                <button
                  type="button"
                  onClick={() => handleSelectView("apprentice")}
                  className={`kr-btn w-full ${
                    roleMode === "apprentice" ? "kr-btn-dark" : "kr-btn-lilac"
                  }`}
                >
                  {roleMode === "apprentice" ? "Apprentice View Active" : "Select Apprentice View"}
                </button>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* Section C — Apprentice Registration (hidden until Round 3) / Authorized Provisioning */}
      {(ENABLE_PUBLIC_APPRENTICE_REGISTRATION || canProvisionSenior) && (
        <ApprenticeRegistrationPanel
          canProvisionSenior={canProvisionSenior}
          provisioningOnly={!ENABLE_PUBLIC_APPRENTICE_REGISTRATION}
          authRole={authUser?.auth_role}
          formError={formError}
          fullName={fullName}
          setFullName={setFullName}
          regUsername={regUsername}
          setRegUsername={setRegUsername}
          regPin={regPin}
          setRegPin={setRegPin}
          selectedTradeId={selectedTrade?.id ?? tradeId}
          setTradeId={setTradeId}
          activeTrades={activeTrades}
          roleChoice={roleChoice}
          setRoleChoice={setRoleChoice}
          workshopId={workshopId}
          setWorkshopId={setWorkshopId}
          workshops={workshops}
          yearsExperience={yearsExperience}
          setYearsExperience={setYearsExperience}
          languageCode={languageCode}
          setLanguageCode={setLanguageCode}
          languages={languages}
          specialization={specialization}
          setSpecialization={setSpecialization}
          submitting={submitting}
          onSubmit={handleCreateProfile}
        />
      )}

      {/* Section D — Workshop Profiles */}
      {canProvisionSenior && workers.length > 0 ? (
        <section aria-labelledby="workshop-profiles-heading" className="kr-paper p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="workshop-profiles-heading"
                className="text-lg font-medium tracking-tight text-[#10292d]"
              >
                Workshop Profiles ({workers.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#66726f]">
                Select an authorized worker profile for session attribution and review tracking.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => navigate("/trade")}
                className="kr-btn kr-btn-ghost !min-h-[38px] !px-4 text-xs"
              >
                Trade Profile
              </button>
              <button
                type="button"
                onClick={() => navigate(roleMode === "apprentice" ? "/apprentice" : "/master")}
                className="kr-btn kr-btn-dark !min-h-[38px] !px-4 text-xs"
              >
                Open Dashboard
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {workers.map((worker) => (
              <button
                key={worker.id}
                type="button"
                onClick={() => {
                  setActiveWorkerId(worker.id);
                  setNotification(`Active profile set to ${worker.full_name}.`);
                }}
                className={`rounded-xl border p-3.5 text-left transition ${
                  activeWorkerId === worker.id
                    ? "border-[#0f3238] bg-[#f5f4ee]"
                    : "border-[#e2e0d6] bg-white hover:border-[#0f3238]/50 hover:bg-[#faf9f6]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-[#10292d]">{worker.full_name}</span>
                  {activeWorkerId === worker.id && (
                    <span className="rounded-full bg-[#0f3238] px-2 py-0.5 text-[10px] font-medium text-white">
                      Selected
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-[#66726f]">
                  {formatRoleLabel(worker.role)} · {worker.years_experience} yrs ·{" "}
                  {worker.preferred_language_code.toUpperCase()}
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <PointerGlowCard className="p-6">
          <div
            aria-labelledby="workshop-profiles-heading"
            className="flex flex-wrap items-center justify-between gap-4"
          >
            <div>
              <h2 id="workshop-profiles-heading" className="text-base font-medium text-[#10292d]">
                Workshop Profiles
              </h2>
              <p className="mt-1 text-xs text-[#66726f]">
                No workshop profiles loaded yet. Sign in with an authorized account to manage team
                profiles.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/trade")}
              className="kr-btn kr-btn-ghost !min-h-[38px] !px-4 text-xs"
            >
              View Trade Profiles
            </button>
          </div>
        </PointerGlowCard>
      )}
    </AppShell>
  );
}
