import { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAppContext } from "../context/AppContext";
import { APP_NAV_LINKS, isNavActivePath, SiteFooter, SiteHeader } from "./SiteChrome";
import { TealLabel } from "./TealPrimitives";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

/**
 * Unified Teal Treasury application layout shared across all non-landing routes.
 * Preserves architectural grid & lilac mist page header, sleek hairline workspace rail,
 * role-filtered navigation, accessibility markers, notifications, and unified footer.
 */
export function AppShell({
  title,
  subtitle,
  eyebrow,
  breadcrumbs,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  breadcrumbs: BreadcrumbItem[];
  children: ReactNode;
}) {
  const location = useLocation();
  const {
    roleMode,
    activeTrade,
    notification,
    setNotification,
    error,
    refreshFoundationData,
  } = useAppContext();

  const visibleNav = APP_NAV_LINKS.filter(
    (item) => item.roles === "all" || item.roles === roleMode
  );

  return (
    <div className="kr-shell-root flex min-h-screen flex-col">
      <SiteHeader variant="app" />

      {/* Architectural Subhero Band — continuous Teal Treasury language across every page */}
      <section className="no-print kr-hero-stage border-b border-[#e2e0d6] py-8 sm:py-10">
        <div
          className="kr-hero-glow !inset-[-180px_10%_auto_10%] !h-[340px] !opacity-80"
          aria-hidden="true"
        />
        <div className="kr-hero-grid !opacity-55" aria-hidden="true" />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0 max-w-3xl">
              <nav
                aria-label="Breadcrumb"
                className="flex flex-wrap items-center gap-1.5 text-xs text-[#66726f]"
              >
                {breadcrumbs.map((crumb, index) => (
                  <span key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
                    {index > 0 && <span aria-hidden="true">/</span>}
                    {crumb.to ? (
                      <Link
                        to={crumb.to}
                        className="font-medium text-[#0f3238] hover:underline"
                      >
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="font-medium text-[#10292d]">{crumb.label}</span>
                    )}
                  </span>
                ))}
              </nav>

              {eyebrow && (
                <div className="mt-3">
                  <TealLabel>{eyebrow}</TealLabel>
                </div>
              )}

              <h1 className="kr-h1-compact mt-2.5">{title}</h1>
              {subtitle && (
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#66726f] sm:text-[15px]">
                  {subtitle}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-full border border-[#e2e0d6] bg-white/85 px-4 py-2 text-xs backdrop-blur-sm">
              <span className="text-[#66726f]">Trade:</span>
              <span className="font-semibold text-[#10292d]">
                {activeTrade ? activeTrade.name : "Motorcycle Mechanics"}
              </span>
              <span className="text-[#e2e0d6]" aria-hidden="true">
                |
              </span>
              <Link
                to="/trade"
                className="font-medium text-[#8c7b33] underline decoration-[#e2e0d6] underline-offset-4 hover:decoration-[#8c7b33]"
              >
                Switch
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-8 px-4 py-8 sm:px-6 lg:gap-10">
        {/* Clean Teal Treasury Architectural Left Navigation Rail */}
        <aside className="no-print hidden w-52 shrink-0 lg:block">
          <div className="sticky top-24 border-r border-[#e2e0d6] pr-5">
            <div className="mb-3 px-2">
              <TealLabel>
                {roleMode === "master" ? "Master Workspace" : "Apprentice Workspace"}
              </TealLabel>
            </div>
            <nav aria-label="Primary sidebar navigation" className="space-y-1">
              {visibleNav.map((item) => {
                const active = isNavActivePath(location.pathname, item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    className={`block rounded-full px-3.5 py-2 text-[13.5px] font-medium transition ${
                      active
                        ? "bg-[#0f3238] text-white shadow-krSoft"
                        : "text-[#66726f] hover:bg-white hover:text-[#10292d]"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <main className="min-w-0 flex-1 space-y-6">
          {notification && (
            <div
              role="status"
              className="no-print kr-paper flex items-center justify-between gap-3 px-4 py-3 text-sm text-[#10292d]"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#2f7d57]"
                  aria-hidden="true"
                />
                <span>{notification}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotification(null)}
                className="rounded-full border border-[#e2e0d6] bg-[#faf9f6] px-3 py-1 text-xs font-medium text-[#66726f] hover:text-[#10292d]"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50/90 px-4 py-3 text-sm text-red-900"
            >
              <span>Backend error: {error}</span>
              <button
                type="button"
                onClick={() => void refreshFoundationData()}
                className="rounded-full border border-red-300 bg-white px-3.5 py-1 text-xs font-medium text-red-900 hover:bg-red-100"
              >
                Retry
              </button>
            </div>
          )}

          {children}
        </main>
      </div>

      <SiteFooter />
    </div>
  );
}
