import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiClient, GuideRevision, GuideStep, KnowledgeGuide } from "../api/client";
import { AppShell } from "../components/AppShell";
import { GuideStatusBadge } from "../components/StatusBadges";
import { useAppContext } from "../context/AppContext";
import { getTradeTerminology } from "../utils/tradeTerminology";

function EditableList({
  label,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
}) {
  const [draftItem, setDraftItem] = useState("");

  const addItem = () => {
    const trimmed = draftItem.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setDraftItem("");
  };

  return (
    <div className="kr-paper p-5">
      <div className="text-sm font-semibold text-[#10292d]">{label}</div>
      <div className="mt-2.5 space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="text"
              value={item}
              onChange={(e) => {
                const copy = [...items];
                copy[idx] = e.target.value;
                onChange(copy);
              }}
              aria-label={`${label} item ${idx + 1}`}
              className="kr-input flex-1 !min-h-[38px] !py-1.5"
            />
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== idx))}
              className="rounded-full border border-[#e2e0d6] px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input
          type="text"
          value={draftItem}
          onChange={(e) => setDraftItem(e.target.value)}
          placeholder={placeholder}
          className="kr-input flex-1 !min-h-[38px] !bg-[#faf9f6] !py-1.5"
        />
        <button
          type="button"
          onClick={addItem}
          className="kr-btn kr-btn-ghost !min-h-[38px] !px-3.5 text-xs"
        >
          Add Item
        </button>
      </div>
    </div>
  );
}

export function GuideEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeWorker, setNotification } = useAppContext();

  const [guide, setGuide] = useState<KnowledgeGuide | null>(null);
  const [revisions, setRevisions] = useState<GuideRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [equipmentDetails, setEquipmentDetails] = useState("");
  const [circuitOrLocation, setCircuitOrLocation] = useState("");
  const [problemDescription, setProblemDescription] = useState("");
  const [conditions, setConditions] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [observations, setObservations] = useState<string[]>([]);
  const [diagnosticHistory, setDiagnosticHistory] = useState<string[]>([]);
  const [causes, setCauses] = useState<string[]>([]);
  const [findings, setFindings] = useState<string[]>([]);
  const [tools, setTools] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [steps, setSteps] = useState<GuideStep[]>([]);
  const [verificationNotes, setVerificationNotes] = useState("");
  const [changeSummary, setChangeSummary] = useState("Updated structured sections");

  useEffect(() => {
    let mounted = true;
    const guideId = Number(id);
    if (!guideId) {
      setError("Invalid guide ID.");
      setLoading(false);
      return;
    }

    setLoading(true);
    Promise.all([apiClient.getGuide(guideId), apiClient.getGuideRevisions(guideId)])
      .then(([g, revList]) => {
        if (!mounted) return;
        setGuide(g);
        setRevisions(revList);
        const rev = g.latest_revision;
        setTitle(rev?.title ?? g.title);
        setSummary(rev?.summary ?? g.summary);
        setEquipmentDetails(rev?.equipment_details ?? "");
        setCircuitOrLocation(rev?.circuit_or_location ?? "");
        setProblemDescription(rev?.problem_description ?? "");
        setConditions(rev?.conditions ?? "");
        setSymptoms(rev?.symptoms ?? []);
        setObservations(rev?.diagnostic_observations ?? []);
        setDiagnosticHistory(rev?.diagnostic_history ?? []);
        setCauses(rev?.possible_causes ?? []);
        setFindings(rev?.confirmed_findings ?? []);
        setTools(rev?.tools_required ?? []);
        setWarnings(rev?.safety_warnings ?? []);
        setSteps(rev?.steps ?? []);
        setVerificationNotes(rev?.verification_notes ?? "");
      })
      .catch((err) => {
        if (mounted) setError(err instanceof Error ? err.message : "Failed to load guide.");
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [id]);

  const handleSaveDraft = async (e: FormEvent) => {
    e.preventDefault();
    if (!guide) return;
    if (title.trim().length < 3) {
      setError("Guide title must be at least 3 characters.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const normalizedSteps = steps
        .filter((s) => s.instruction.trim().length > 0)
        .map((s, idx) => ({
          step_number: idx + 1,
          instruction: s.instruction.trim(),
          check_point: s.check_point.trim(),
        }));

      const updated = await apiClient.updateGuide(guide.id, {
        title: title.trim(),
        summary: summary.trim(),
        equipment_details: equipmentDetails.trim(),
        circuit_or_location: circuitOrLocation.trim(),
        problem_description: problemDescription.trim(),
        conditions: conditions.trim(),
        symptoms,
        diagnostic_observations: observations,
        diagnostic_history: diagnosticHistory,
        possible_causes: causes,
        confirmed_findings: findings,
        tools_required: tools,
        safety_warnings: warnings,
        steps: normalizedSteps,
        verification_notes: verificationNotes.trim(),
        change_summary: changeSummary.trim() || "Updated guide draft",
        edited_by_worker_id: activeWorker?.id,
      });

      setNotification(
        `Saved Revision ${updated.current_revision_number}. ${
          guide.status === "approved" || guide.approved_revision_number !== null
            ? "New revision set to pending_review while previously approved revision remains live for apprentices."
            : ""
        }`
      );
      navigate(`/master/guide/${guide.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save guide revision.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AppShell
        title="Guide Editor"
        breadcrumbs={[{ label: "Master", to: "/master" }, { label: "Edit Guide" }]}
      >
        <div className="kr-paper p-6 text-sm text-[#66726f]">Loading guide editor...</div>
      </AppShell>
    );
  }

  if (!guide) {
    return (
      <AppShell
        title="Guide Editor"
        breadcrumbs={[{ label: "Master", to: "/master" }, { label: "Edit Guide" }]}
      >
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error || "Guide not found."}
        </div>
      </AppShell>
    );
  }

  const terminology = getTradeTerminology(guide.trade_slug);

  return (
    <AppShell
      title={`Edit: ${guide.title}`}
      subtitle="Section-by-section editor preserving immutable revision history."
      breadcrumbs={[
        { label: "Master", to: "/master" },
        { label: `Guide #${guide.id}`, to: `/master/guide/${guide.id}` },
        { label: "Edit" },
      ]}
    >
      {(guide.status === "approved" || guide.approved_revision_number !== null) && (
        <div className="rounded-2xl border border-[#8c7b33]/40 bg-[#fcfaf2] p-4 text-sm text-[#10292d]">
          <strong className="text-[#8c7b33]">Revision Protection Active:</strong> Saving changes
          creates Revision {guide.current_revision_number + 1} (linked to parent Revision{" "}
          {guide.current_revision_number}) in <strong>pending_review</strong> status. Approved
          Revision {guide.approved_revision_number} remains untouched and available to apprentices
          until this new revision is approved.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSaveDraft} className="space-y-5">
        <div className="kr-paper grid gap-4 p-6 sm:grid-cols-2">
          <div className="flex items-center gap-2 sm:col-span-2">
            <GuideStatusBadge status={guide.status} />
            <span className="font-mono text-xs text-[#66726f]">
              Current Revision: #{guide.current_revision_number}
            </span>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-title" className="block text-xs font-medium text-[#10292d]">
              Guide Title *
            </label>
            <input
              id="edit-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="edit-equip" className="block text-xs font-medium text-[#10292d]">
              {terminology.equipmentLabel}
            </label>
            <input
              id="edit-equip"
              type="text"
              value={equipmentDetails}
              onChange={(e) => setEquipmentDetails(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="edit-loc" className="block text-xs font-medium text-[#10292d]">
              {terminology.locationLabel}
            </label>
            <input
              id="edit-loc"
              type="text"
              value={circuitOrLocation}
              onChange={(e) => setCircuitOrLocation(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-cond" className="block text-xs font-medium text-[#10292d]">
              {terminology.conditionsLabel}
            </label>
            <input
              id="edit-cond"
              type="text"
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-summary" className="block text-xs font-medium text-[#10292d]">
              Summary
            </label>
            <textarea
              id="edit-summary"
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="edit-problem" className="block text-xs font-medium text-[#10292d]">
              {terminology.problemLabel}
            </label>
            <textarea
              id="edit-problem"
              rows={2}
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <EditableList
            label={terminology.symptomsLabel}
            items={symptoms}
            onChange={setSymptoms}
            placeholder="Add observed symptom..."
          />
          <EditableList
            label={terminology.observationsLabel}
            items={observations}
            onChange={setObservations}
            placeholder="Add diagnostic observation..."
          />
          <EditableList
            label={terminology.causesLabel}
            items={causes}
            onChange={setCauses}
            placeholder="Add possible cause..."
          />
          <EditableList
            label={terminology.findingsLabel}
            items={findings}
            onChange={setFindings}
            placeholder="Add confirmed finding..."
          />
          <EditableList
            label="Tools Required"
            items={tools}
            onChange={setTools}
            placeholder="Add tool or gauge..."
          />
          {terminology.isElectrician && (
            <EditableList
              label="Diagnostic History"
              items={diagnosticHistory}
              onChange={setDiagnosticHistory}
              placeholder="Add earlier breaker/test history..."
            />
          )}
          <EditableList
            label={terminology.safetyHeading}
            items={warnings}
            onChange={setWarnings}
            placeholder="Add safety precaution..."
          />
        </div>

        <section className="kr-paper p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
              Procedure Steps
            </h2>
            <button
              type="button"
              onClick={() =>
                setSteps([
                  ...steps,
                  { step_number: steps.length + 1, instruction: "", check_point: "" },
                ])
              }
              className="kr-btn kr-btn-ghost !min-h-[34px] !px-3.5 text-xs"
            >
              Add Step
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {steps.map((step, idx) => (
              <div key={idx} className="kr-paper-soft p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#8c7b33]">
                    Step {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSteps(steps.filter((_, i) => i !== idx))}
                    className="text-xs font-medium text-red-700 hover:underline"
                  >
                    Remove Step
                  </button>
                </div>
                <input
                  type="text"
                  value={step.instruction}
                  onChange={(e) => {
                    const copy = [...steps];
                    copy[idx] = { ...copy[idx], instruction: e.target.value };
                    setSteps(copy);
                  }}
                  placeholder="Instruction..."
                  className="kr-input mt-2"
                />
                <input
                  type="text"
                  value={step.check_point}
                  onChange={(e) => {
                    const copy = [...steps];
                    copy[idx] = { ...copy[idx], check_point: e.target.value };
                    setSteps(copy);
                  }}
                  placeholder="Check point / verification note..."
                  className="kr-input mt-2 !text-xs"
                />
              </div>
            ))}
          </div>
        </section>

        <div className="kr-paper grid gap-4 p-6 sm:grid-cols-2">
          <div>
            <label htmlFor="edit-verif" className="block text-xs font-medium text-[#10292d]">
              {terminology.verificationLabel}
            </label>
            <input
              id="edit-verif"
              type="text"
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>
          <div>
            <label htmlFor="edit-change" className="block text-xs font-medium text-[#10292d]">
              Revision Change Summary *
            </label>
            <input
              id="edit-change"
              type="text"
              required
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              className="kr-input mt-1.5"
            />
          </div>

          <div className="flex flex-wrap gap-3 pt-2 sm:col-span-2">
            <button type="submit" disabled={saving} className="kr-btn kr-btn-dark">
              {saving ? "Saving Revision..." : "Save Draft Revision"}
            </button>
            <Link to={`/master/guide/${guide.id}`} className="kr-btn kr-btn-ghost">
              Cancel
            </Link>
          </div>
        </div>
      </form>

      <section className="kr-paper p-6">
        <h2 className="text-base font-semibold tracking-tight text-[#10292d]">
          Revision History ({revisions.length})
        </h2>
        <ul className="mt-3 space-y-2 text-xs">
          {revisions.map((rev) => (
            <li
              key={rev.id}
              className="kr-paper-soft flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
            >
              <span>
                <strong>Rev {rev.revision_number}</strong>
                {rev.parent_revision_number ? ` (from Rev ${rev.parent_revision_number})` : ""} —{" "}
                {rev.change_summary}
              </span>
              <span className="text-[#66726f]">
                {rev.is_published_snapshot
                  ? "Published Approved Snapshot"
                  : rev.approval_status_at_revision}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </AppShell>
  );
}
