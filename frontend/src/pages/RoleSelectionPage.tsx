import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient, WorkerRole } from "../api/client";
import { AppShell } from "../components/AppShell";
import { useAppContext } from "../context/AppContext";

export function RoleSelectionPage() {
  const navigate = useNavigate();
  const {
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

  const [fullName, setFullName] = useState("");
  const [roleChoice, setRoleChoice] = useState<WorkerRole>("master_mechanic");
  const [tradeId, setTradeId] = useState<number>(activeTrade?.id ?? 1);
  const [workshopId, setWorkshopId] = useState<string>("");
  const [languageCode, setLanguageCode] = useState("te");
  const [yearsExperience, setYearsExperience] = useState("10");
  const [specialization, setSpecialization] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const chooseRoleCard = (mode: "master" | "apprentice") => {
    setRoleMode(mode);
    if (mode === "master") {
      setRoleChoice(activeTrade?.slug === "electrical-work" ? "experienced_electrician" : "master_mechanic");
      setYearsExperience("12");
    } else {
      setRoleChoice(activeTrade?.slug === "electrical-work" ? "apprentice_electrician" : "apprentice_mechanic");
      setYearsExperience("1");
    }
  };

  const handleCreateProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (fullName.trim().length < 2) {
      setFormError("Please enter a worker name (at least 2 characters).");
      return;
    }

    setSubmitting(true);
    try {
      const created = await apiClient.createWorker({
        full_name: fullName.trim(),
        role: roleChoice,
        trade_id: Number(tradeId || activeTrade?.id || 1),
        workshop_id: workshopId ? Number(workshopId) : null,
        preferred_language_code: languageCode,
        years_experience: Math.max(0, Number(yearsExperience) || 0),
        specialization: specialization.trim(),
        is_demo: false,
      });
      await refreshFoundationData();
      setActiveWorkerId(created.id);
      const isApprentice = created.role.includes("apprentice");
      setRoleMode(isApprentice ? "apprentice" : "master");
      setNotification(`Saved worker profile "${created.full_name}" to backend database.`);
      setFullName("");
      setSpecialization("");
      navigate("/trade");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save worker profile.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Role Selection & Worker Profile"
      subtitle="Select your primary role or register a worker profile stored in the Knowledge Rescue backend."
      breadcrumbs={[{ label: "Overview", to: "/" }, { label: "Role Selection" }]}
    >
      <div className="grid gap-6 md:grid-cols-2">
        <button
          type="button"
          onClick={() => chooseRoleCard("master")}
          className={`rounded-xl border p-6 text-left shadow-sm transition ${
            roleMode === "master"
              ? "border-[#172536] bg-white ring-2 ring-[#172536]/15"
              : "border-[#E7E5DF] bg-white hover:border-[#416B8A]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-heading text-lg font-bold text-[#172536]">
              Master Mechanic / Senior Technician
            </span>
            {roleMode === "master" && (
              <span className="rounded bg-[#172536] px-2.5 py-0.5 text-xs font-semibold text-white">
                Selected
              </span>
            )}
          </div>
          <ul className="mt-3 space-y-1.5 text-sm text-[#777B80]">
            <li>• Capture practical diagnostic and repair knowledge.</li>
            <li>• Share workshop experience and tool precautions.</li>
            <li>• Review and explicitly approve knowledge guides.</li>
          </ul>
        </button>

        <button
          type="button"
          onClick={() => chooseRoleCard("apprentice")}
          className={`rounded-xl border p-6 text-left shadow-sm transition ${
            roleMode === "apprentice"
              ? "border-[#172536] bg-white ring-2 ring-[#172536]/15"
              : "border-[#E7E5DF] bg-white hover:border-[#416B8A]"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-heading text-lg font-bold text-[#172536]">
              Apprentice
            </span>
            {roleMode === "apprentice" && (
              <span className="rounded bg-[#172536] px-2.5 py-0.5 text-xs font-semibold text-white">
                Selected
              </span>
            )}
          </div>
          <ul className="mt-3 space-y-1.5 text-sm text-[#777B80]">
            <li>• Learn exclusively from approved knowledge guides.</li>
            <li>• Ask troubleshooting questions safely.</li>
            <li>• Access documented repair procedures and safety warnings.</li>
          </ul>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-5">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Select Existing Profile
          </h2>
          <p className="mt-1 text-xs text-[#777B80]">
            Switch the active worker attributed to interviews, reviews, or apprentice queries.
          </p>
          <div className="mt-4 space-y-2.5">
            {workers.map((worker) => (
              <button
                key={worker.id}
                type="button"
                onClick={() => {
                  setActiveWorkerId(worker.id);
                  setRoleMode(worker.role.includes("apprentice") ? "apprentice" : "master");
                  setNotification(`Active profile switched to ${worker.full_name}.`);
                }}
                className={`w-full rounded-lg border p-3 text-left text-sm transition ${
                  activeWorkerId === worker.id
                    ? "border-[#416B8A] bg-[#F7F6F2]"
                    : "border-[#E7E5DF] bg-white hover:bg-[#F7F6F2]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#172536]">{worker.full_name}</span>
                  {worker.is_demo && (
                    <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                      Demo
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-[#777B80]">
                  {worker.role.replace(/_/g, " ")} · {worker.years_experience} yrs · Lang:{" "}
                  {worker.preferred_language_code.toUpperCase()}
                </div>
              </button>
            ))}
          </div>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => navigate("/trade")}
              className="rounded-lg bg-[#172536] px-4 py-2 text-sm font-semibold text-white hover:bg-[#172536]/90"
            >
              Continue to Trade Selection
            </button>
            <button
              type="button"
              onClick={() => navigate(roleMode === "apprentice" ? "/apprentice" : "/master")}
              className="rounded-lg border border-[#E7E5DF] px-4 py-2 text-sm font-semibold text-[#172536] hover:bg-[#F7F6F2]"
            >
              Go to Dashboard
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-[#E7E5DF] bg-white p-6 shadow-sm lg:col-span-7">
          <h2 className="font-heading text-lg font-bold text-[#172536]">
            Register New Worker Profile
          </h2>
          <p className="mt-1 text-xs text-[#777B80]">
            Persisted directly in SQLite via <code>POST /api/workers</code>. Extensible across
            mechanics, electricians, and future trades.
          </p>

          <form onSubmit={handleCreateProfile} className="mt-4 space-y-4">
            {formError && (
              <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="worker-name" className="block text-xs font-semibold text-[#172536]">
                  Full Name *
                </label>
                <input
                  id="worker-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., Venkat Rao"
                  className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="worker-role" className="block text-xs font-semibold text-[#172536]">
                  Role *
                </label>
                <select
                  id="worker-role"
                  value={roleChoice}
                  onChange={(e) => setRoleChoice(e.target.value as WorkerRole)}
                  className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
                >
                  <option value="master_mechanic">Master Mechanic</option>
                  <option value="apprentice_mechanic">Apprentice Mechanic</option>
                  <option value="experienced_electrician">Experienced Electrician</option>
                  <option value="apprentice_electrician">Apprentice Electrician</option>
                  <option value="master_worker">Master Worker (Other Trade)</option>
                  <option value="apprentice">Apprentice (Other Trade)</option>
                </select>
              </div>

              <div>
                <label htmlFor="worker-trade" className="block text-xs font-semibold text-[#172536]">
                  Primary Trade *
                </label>
                <select
                  id="worker-trade"
                  value={tradeId}
                  onChange={(e) => setTradeId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
                >
                  {trades
                    .filter((t) => t.is_active)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label htmlFor="worker-lang" className="block text-xs font-semibold text-[#172536]">
                  Preferred Language *
                </label>
                <select
                  id="worker-lang"
                  value={languageCode}
                  onChange={(e) => setLanguageCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
                >
                  {languages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.name} ({lang.native_name})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="worker-workshop" className="block text-xs font-semibold text-[#172536]">
                  Workshop / Center (Optional)
                </label>
                <select
                  id="worker-workshop"
                  value={workshopId}
                  onChange={(e) => setWorkshopId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7E5DF] bg-white px-3 py-2 text-sm"
                >
                  <option value="">Independent / No workshop selected</option>
                  {workshops.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="worker-exp" className="block text-xs font-semibold text-[#172536]">
                  Years of Experience
                </label>
                <input
                  id="worker-exp"
                  type="number"
                  min={0}
                  max={80}
                  value={yearsExperience}
                  onChange={(e) => setYearsExperience(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="worker-spec" className="block text-xs font-semibold text-[#172536]">
                Specialization
              </label>
              <input
                id="worker-spec"
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="e.g., Carburetor tuning, gearbox overhaul, or DB earthing"
                className="mt-1 w-full rounded-lg border border-[#E7E5DF] px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#172536] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#172536]/90 disabled:opacity-50"
            >
              {submitting ? "Saving Profile..." : "Save Profile & Continue"}
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
