import { useNavigate } from "react-router-dom";
import { MarkedHeadline, TealLabel } from "./TealPrimitives";

/**
 * Governance & Workspace Security Model panel for the Sign In view.
 *
 * Preserved as a standalone component for Round 3 restoration; temporarily
 * omitted from RoleSelectionPage during Round 2 presentation.
 */
export function WorkspaceSecurityPanel() {
  const navigate = useNavigate();

  return (
    <aside className="kr-deep flex flex-col justify-between p-6 sm:p-8 lg:col-span-5">
      <div className="relative z-10 space-y-3">
        <TealLabel dark>Workspace Security Model</TealLabel>
        <h2 className="kr-h2 !text-2xl !text-[#eef2ec]">
          <MarkedHeadline lightOnDark text="Built for *trusted* knowledge." />
        </h2>
        <p className="text-sm leading-relaxed text-[#93aaa6]">
          Senior masters capture and verify workshop procedures. Apprentices study exclusively from
          reviewed, approved manuals—never unverified drafts.
        </p>
        <div className="mt-4 space-y-2 border-t border-white/10 pt-4 text-xs text-[#eef2ec]">
          <div className="flex items-center justify-between">
            <span className="text-[#93aaa6]">Public self-registration</span>
            <span className="rounded-full bg-[#2f7d57]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#7ddca8]">
              Apprentice Only
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#93aaa6]">Master &amp; Reviewer issuance</span>
            <span className="rounded-full bg-[#a8963f]/25 px-2.5 py-0.5 text-[11px] font-medium text-[#dfd07a]">
              Authorized Provisioning
            </span>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-6 flex flex-wrap gap-2 border-t border-white/10 pt-5">
        <button
          type="button"
          onClick={() => navigate("/library")}
          className="kr-btn kr-btn-lilac !min-h-[38px] !px-4 text-xs"
        >
          Open Knowledge Library
        </button>
        <button
          type="button"
          onClick={() => navigate("/trade")}
          className="inline-flex min-h-[38px] items-center rounded-full border border-white/20 px-4 text-xs font-medium text-[#eef2ec] transition hover:bg-white/10"
        >
          View 5 Trades
        </button>
      </div>
    </aside>
  );
}
