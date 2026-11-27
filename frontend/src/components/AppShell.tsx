import { ReactNode, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAppContext } from "../context/AppContext";
import { LANGUAGE_CAPABILITIES } from "../utils/tradeTerminology";

interface NavItem {
  to: string;
  label: string;
  roles: "all" | "master" | "apprentice";
}

const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Overview", roles: "all" },
  { to: "/role", label: "Role Selection", roles: "all" },
  { to: "/trade", label: "Trade Profile", roles: "all" },
  { to: "/language", label: "Language", roles: "all" },
  { to: "/master", label: "Master Dashboard", roles: "master" },
  { to: "/master/record", label: "New Recording", roles: "master" },
  { to: "/master/interview", label: "Interview", roles: "master" },
  { to: "/master/transcript", label: "Transcript Review", roles: "master" },
  { to: "/apprentice", label: "Apprentice Home", roles: "apprentice" },
  { to: "/apprentice/assistant", label: "Ask Assistant", roles: "apprentice" },
  { to: "/library", label: "Knowledge Library", roles: "all" },
  { to: "/settings/voice", label: "Voice Settings", roles: "all" },
  { to: "/settings/application", label: "Application Settings", roles: "all" },
];

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export function AppShell({
  title,
  subtitle,
  breadcrumbs,
  children,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs: BreadcrumbItem[];
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const {
    roleMode,
    setRoleMode,
    selectedLanguageCode,
    setSelectedLanguageCode,
    activeTrade,
    activeWorker,
    notification,
    setNotification,
    error,
    refreshFoundationData,
  } = useAppContext();

  const visibleNav = NAV_ITEMS.filter(
    (item) => item.roles === "all" || item.roles === roleMode
  );

  const isActivePath = (path: string) => {
    if (path === "/") return location.pathname === "/";
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#172536]">
      <header className="no-print sticky top-0 z-30 border-b border-[#E7E5DF] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex items-center justify-center rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-2 text-sm font-semibold text-[#172536] hover:bg-[#E7E5DF]/50 lg:hidden"
            >
              Menu
            </button>
            <Link to="/" className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#172536] font-heading text-sm font-bold text-white">
                KR
              </span>
              <div>
                <div className="font-heading text-base font-bold leading-tight text-[#172536]">
                  Knowledge Rescue
                </div>
                <div className="text-xs text-[#777B80]">
                  Skilled Workforce Preservation
                </div>
              </div>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="hidden items-center gap-1 rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] p-1 sm:flex">
              <button
                type="button"
                onClick={() => setRoleMode("master")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  roleMode === "master"
                    ? "bg-[#172536] text-white"
                    : "text-[#777B80] hover:text-[#172536]"
                }`}
              >
                Master View
              </button>
              <button
                type="button"
                onClick={() => setRoleMode("apprentice")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  roleMode === "apprentice"
                    ? "bg-[#172536] text-white"
                    : "text-[#777B80] hover:text-[#172536]"
                }`}
              >
                Apprentice View
              </button>
            </div>

            <label className="sr-only" htmlFor="header-language-select">
              Select active language
            </label>
            <select
              id="header-language-select"
              value={selectedLanguageCode}
              onChange={(e) => setSelectedLanguageCode(e.target.value)}
              aria-label="Language selector"
              className="rounded-lg border border-[#E7E5DF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172536]"
            >
              {LANGUAGE_CAPABILITIES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name} ({lang.nativeName})
                </option>
              ))}
            </select>

            <Link
              to="/role"
              className="hidden items-center gap-2 rounded-lg border border-[#E7E5DF] bg-[#F7F6F2] px-3 py-1.5 text-xs font-medium text-[#172536] hover:border-[#416B8A] md:inline-flex"
            >
              <span className="h-2 w-2 rounded-full bg-[#758777]" aria-hidden="true" />
              <span>{activeWorker ? activeWorker.full_name : "Select Profile"}</span>
            </Link>
          </div>
        </div>
      </header>

      {drawerOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#172536]/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E7E5DF] pb-3">
              <span className="font-heading text-base font-bold text-[#172536]">
                Navigation
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-md border border-[#E7E5DF] px-2.5 py-1 text-xs font-semibold text-[#172536]"
              >
                Close
              </button>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => setRoleMode("master")}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                  roleMode === "master"
                    ? "bg-[#172536] text-white"
                    : "border border-[#E7E5DF] text-[#777B80]"
                }`}
              >
                Master
              </button>
              <button
                type="button"
                onClick={() => setRoleMode("apprentice")}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                  roleMode === "apprentice"
                    ? "bg-[#172536] text-white"
                    : "border border-[#E7E5DF] text-[#777B80]"
                }`}
              >
                Apprentice
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setDrawerOpen(false)}
                  className={`block rounded-lg px-3 py-2 text-sm font-medium ${
                    isActivePath(item.to)
                      ? "bg-[#172536] text-white"
                      : "text-[#172536] hover:bg-[#F7F6F2]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </aside>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6 sm:px-6">
        <aside className="no-print hidden w-60 shrink-0 lg:block">
          <div className="sticky top-20 space-y-4">
            <div className="rounded-xl border border-[#E7E5DF] bg-white p-4 shadow-sm">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#777B80]">
                Active Context
              </div>
              <div className="mt-2 text-sm font-semibold text-[#172536]">
                {activeTrade ? activeTrade.name : "Motorcycle Mechanics"}
              </div>
              <div className="mt-0.5 text-xs text-[#777B80]">
                Role: {roleMode === "master" ? "Master / Reviewer" : "Apprentice Learner"}
              </div>
              <Link
                to="/trade"
                className="mt-2 inline-block text-xs font-semibold text-[#416B8A] hover:underline"
              >
                Switch trade profile
              </Link>
            </div>

            <nav aria-label="Primary sidebar navigation" className="rounded-xl border border-[#E7E5DF] bg-white p-2 shadow-sm">
              {visibleNav.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`block rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActivePath(item.to)
                      ? "bg-[#172536] text-white"
                      : "text-[#172536] hover:bg-[#F7F6F2]"
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-6">
          <div className="no-print border-b border-[#E7E5DF] pb-4">
            <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#777B80]">
              {breadcrumbs.map((crumb, index) => (
                <span key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
                  {index > 0 && <span aria-hidden="true">/</span>}
                  {crumb.to ? (
                    <Link to={crumb.to} className="font-medium text-[#416B8A] hover:underline">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-[#172536]">{crumb.label}</span>
                  )}
                </span>
              ))}
            </nav>
            <h1 className="mt-2 font-heading text-2xl font-bold text-[#172536] sm:text-3xl">
              {title}
            </h1>
            {subtitle && <p className="mt-1 text-sm text-[#777B80]">{subtitle}</p>}
          </div>

          {notification && (
            <div
              role="status"
              className="no-print flex items-center justify-between gap-3 rounded-xl border border-[#758777]/40 bg-white px-4 py-3 text-sm text-[#172536] shadow-sm"
            >
              <span>{notification}</span>
              <button
                type="button"
                onClick={() => setNotification(null)}
                className="rounded border border-[#E7E5DF] px-2 py-0.5 text-xs font-semibold text-[#777B80] hover:text-[#172536]"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
            >
              <span>Backend error: {error}</span>
              <button
                type="button"
                onClick={() => void refreshFoundationData()}
                className="rounded-md border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-900 hover:bg-red-100"
              >
                Retry
              </button>
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}
