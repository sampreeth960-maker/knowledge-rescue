import { FormEvent } from "react";
import { LanguageProfile, TradeProfile, WorkerRole, WorkshopProfile } from "../api/client";
import { TealLabel } from "./TealPrimitives";

export interface ApprenticeRegistrationPanelProps {
  canProvisionSenior: boolean;
  provisioningOnly?: boolean;
  authRole?: string | null;
  formError: string | null;
  fullName: string;
  setFullName: (value: string) => void;
  regUsername: string;
  setRegUsername: (value: string) => void;
  regPin: string;
  setRegPin: (value: string) => void;
  selectedTradeId: number;
  setTradeId: (value: number) => void;
  activeTrades: TradeProfile[];
  roleChoice: WorkerRole;
  setRoleChoice: (value: WorkerRole) => void;
  workshopId: string;
  setWorkshopId: (value: string) => void;
  workshops: WorkshopProfile[];
  yearsExperience: string;
  setYearsExperience: (value: string) => void;
  languageCode: string;
  setLanguageCode: (value: string) => void;
  languages: LanguageProfile[];
  specialization: string;
  setSpecialization: (value: string) => void;
  submitting: boolean;
  onSubmit: (e: FormEvent) => void | Promise<void>;
}

/**
 * Reusable Onboarding & Account Registration form preserved for Round 3 restoration
 * and authorized Master / Reviewer team provisioning.
 */
export function ApprenticeRegistrationPanel({
  canProvisionSenior,
  provisioningOnly = false,
  authRole,
  formError,
  fullName,
  setFullName,
  regUsername,
  setRegUsername,
  regPin,
  setRegPin,
  selectedTradeId,
  setTradeId,
  activeTrades,
  roleChoice,
  setRoleChoice,
  workshopId,
  setWorkshopId,
  workshops,
  yearsExperience,
  setYearsExperience,
  languageCode,
  setLanguageCode,
  languages,
  specialization,
  setSpecialization,
  submitting,
  onSubmit,
}: ApprenticeRegistrationPanelProps) {
  const showProvisioningCopy = canProvisionSenior || provisioningOnly;

  return (
    <section aria-labelledby="apprentice-registration-heading" className="kr-paper p-6 sm:p-8">
      <div className="border-b border-[#e2e0d6] pb-4">
        <TealLabel>{showProvisioningCopy ? "Team Onboarding" : "Open Enrollment"}</TealLabel>
        <h2 id="apprentice-registration-heading" className="kr-h2 mt-2 !text-2xl sm:!text-3xl">
          {showProvisioningCopy ? "Authorized Account Provisioning" : "Apprentice Registration"}
        </h2>
        <p className="mt-1 text-sm text-[#66726f]">
          {showProvisioningCopy
            ? "Provision an authorized workshop team account under administrator controls."
            : "Create an apprentice account to access approved guides and the voice-enabled assistant."}
        </p>
      </div>

      <form onSubmit={onSubmit} className="mt-5 space-y-6">
        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-900"
          >
            {formError}
          </div>
        )}

        <fieldset className="min-w-0 w-full space-y-3">
          <legend className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8c7b33]">
            Personal Information
          </legend>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="min-w-0">
              <label htmlFor="worker-name" className="block text-xs font-medium text-[#10292d]">
                Full Name *
              </label>
              <input
                id="worker-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Kiran Kumar"
                className="kr-input mt-1.5"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="reg-username" className="block text-xs font-medium text-[#10292d]">
                Username *
              </label>
              <input
                id="reg-username"
                type="text"
                required
                value={regUsername}
                onChange={(e) => setRegUsername(e.target.value)}
                placeholder="e.g., kiran_apprentice"
                className="kr-input mt-1.5"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="reg-pin" className="block text-xs font-medium text-[#10292d]">
                Account PIN *
              </label>
              <input
                id="reg-pin"
                type="password"
                required
                value={regPin}
                onChange={(e) => setRegPin(e.target.value)}
                placeholder="Minimum 4 characters"
                className="kr-input mt-1.5"
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="min-w-0 w-full space-y-3 border-t border-[#e2e0d6] pt-5">
          <legend className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#8c7b33]">
            Professional Information
          </legend>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="min-w-0">
              <label htmlFor="worker-trade" className="block text-xs font-medium text-[#10292d]">
                {showProvisioningCopy ? "Primary Trade *" : "Apprentice Trade *"}
              </label>
              <select
                id="worker-trade"
                value={selectedTradeId}
                onChange={(e) => setTradeId(Number(e.target.value))}
                className="kr-input mt-1.5"
              >
                {activeTrades.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            {canProvisionSenior && (
              <div className="min-w-0">
                <label htmlFor="worker-role" className="block text-xs font-medium text-[#10292d]">
                  Account Role *
                </label>
                <select
                  id="worker-role"
                  value={roleChoice}
                  onChange={(e) => setRoleChoice(e.target.value as WorkerRole)}
                  className="kr-input mt-1.5"
                >
                  {authRole === "master_mechanic" && (
                    <>
                      <option value="master_mechanic">Master Mechanic (Provisioned)</option>
                      <option value="master_worker">Master Technician (Provisioned)</option>
                    </>
                  )}
                  {authRole === "electrician_reviewer" && (
                    <option value="experienced_electrician">
                      Electrician Reviewer (Provisioned)
                    </option>
                  )}
                  <option value="apprentice_mechanic">Apprentice Mechanic</option>
                  <option value="apprentice_electrician">Apprentice Electrician</option>
                  <option value="apprentice">Apprentice</option>
                </select>
              </div>
            )}

            <div className="min-w-0">
              <label htmlFor="worker-workshop" className="block text-xs font-medium text-[#10292d]">
                Workshop or Training Center (Optional)
              </label>
              <select
                id="worker-workshop"
                value={workshopId}
                onChange={(e) => setWorkshopId(e.target.value)}
                className="kr-input mt-1.5"
              >
                <option value="">Independent / No workshop selected</option>
                {workshops.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.city})
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="worker-exp" className="block text-xs font-medium text-[#10292d]">
                Years of Experience
              </label>
              <input
                id="worker-exp"
                type="number"
                min={0}
                max={80}
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
                className="kr-input mt-1.5"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="worker-lang" className="block text-xs font-medium text-[#10292d]">
                Preferred Language *
              </label>
              <select
                id="worker-lang"
                value={languageCode}
                onChange={(e) => setLanguageCode(e.target.value)}
                className="kr-input mt-1.5"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name} ({lang.native_name})
                  </option>
                ))}
              </select>
            </div>

            <div
              className={`min-w-0 ${
                canProvisionSenior ? "lg:col-span-1" : "sm:col-span-2 lg:col-span-2"
              }`}
            >
              <label htmlFor="worker-spec" className="block text-xs font-medium text-[#10292d]">
                Specialization (Optional)
              </label>
              <input
                id="worker-spec"
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="e.g., Engine service, domestic wiring, or pipe fitting"
                className="kr-input mt-1.5"
              />
            </div>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e0d6] pt-4">
          <p className="text-xs text-[#66726f]">
            {showProvisioningCopy
              ? "Select an authorized role above to provision team accounts."
              : "Public self-registration creates Apprentice accounts only."}
          </p>
          <button type="submit" disabled={submitting} className="kr-btn kr-btn-dark">
            {submitting
              ? "Creating Account..."
              : showProvisioningCopy
                ? "Provision Account"
                : "Register Apprentice Account"}
          </button>
        </div>
      </form>
    </section>
  );
}
