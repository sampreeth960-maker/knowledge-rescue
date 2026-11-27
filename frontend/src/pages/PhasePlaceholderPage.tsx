import { Link } from "react-router-dom";

interface PhasePlaceholderPageProps {
  title: string;
  summary: string;
}

export function PhasePlaceholderPage({ title, summary }: PhasePlaceholderPageProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
        Reserved for Phase 2+
      </span>
      <h1 className="mt-3 text-xl font-bold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{summary}</p>
      <Link
        to="/"
        className="mt-4 inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        Back to Foundation Diagnostics
      </Link>
    </section>
  );
}
