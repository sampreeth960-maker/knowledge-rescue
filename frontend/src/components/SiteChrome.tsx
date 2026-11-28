import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useAppContext } from "../context/AppContext";
import { KnowledgeVaultMark } from "./TealPrimitives";

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  gsap.registerPlugin(ScrollTrigger);
}

export interface SiteNavLink {
  to: string;
  label: string;
  roles: "all" | "master" | "apprentice";
  isAnchor?: boolean;
}

export const APP_NAV_LINKS: SiteNavLink[] = [
  { to: "/", label: "Overview", roles: "all" },
  { to: "/trade", label: "Trade Profile", roles: "all" },
  { to: "/master", label: "Master Dashboard", roles: "master" },
  { to: "/master/record", label: "New Recording", roles: "master" },
  { to: "/master/transcript", label: "Transcript Review", roles: "master" },
  { to: "/apprentice", label: "Apprentice Home", roles: "apprentice" },
  { to: "/apprentice/assistant", label: "Ask Assistant", roles: "apprentice" },
  { to: "/library", label: "Knowledge Library", roles: "all" },
  { to: "/settings/voice", label: "Voice Settings", roles: "all" },
  { to: "/settings/application", label: "Application Settings", roles: "all" },
];

export function isNavActivePath(pathname: string, targetPath: string): boolean {
  if (targetPath === "/" || targetPath === "/master" || targetPath === "/apprentice") {
    return pathname === targetPath;
  }
  if (targetPath === "/master/record") {
    return pathname === "/master/record" || pathname === "/master/interview";
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}

/**
 * Unified sticky frosted header shared across BOTH the Landing page and every
 * authenticated / onboarding route so there is never two disconnected headers.
 */
export function SiteHeader({ variant = "app" }: { variant?: "landing" | "app" }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { authUser, round2DemoAccess, enterDemoRole, roleMode, setRoleMode, activeWorker } =
    useAppContext();

  const isApprenticeLocked = !round2DemoAccess && authUser?.auth_role === "apprentice";
  const visibleNav = APP_NAV_LINKS.filter(
    (item) => item.roles === "all" || item.roles === roleMode
  );

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function" ||
      !progressRef.current
    ) {
      return;
    }
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const ctx = gsap.context(() => {
      gsap.to(progressRef.current, {
        scaleX: 1,
        ease: "none",
        scrollTrigger: {
          start: 0,
          end: "max",
          scrub: true,
        },
      });
    });

    return () => ctx.revert();
  }, [location.pathname]);

  const handleSwitchRoleMode = async (nextRole: "master" | "apprentice") => {
    if (isApprenticeLocked && nextRole === "master") {
      setRoleMode("master");
      return;
    }
    if (round2DemoAccess && typeof enterDemoRole === "function") {
      const targetAuthRole = nextRole === "apprentice" ? "apprentice" : "master_mechanic";
      if (!authUser || authUser.auth_role !== targetAuthRole) {
        try {
          await enterDemoRole(nextRole);
        } catch {
          setRoleMode(nextRole);
        }
      } else {
        setRoleMode(nextRole);
      }
    } else {
      setRoleMode(nextRole);
    }
    if (location.pathname !== "/library") {
      navigate(nextRole === "apprentice" ? "/apprentice" : "/master");
    }
  };

  const handleOpenWorkbench = async () => {
    const nextPath = roleMode === "apprentice" ? "/apprentice" : "/master";
    if (authUser) {
      if (authUser.auth_role === "apprentice" && !round2DemoAccess) {
        setRoleMode("apprentice");
        navigate("/apprentice");
      } else {
        setRoleMode(roleMode);
        navigate(nextPath);
      }
      return;
    }
    if (round2DemoAccess && typeof enterDemoRole === "function") {
      try {
        await enterDemoRole(roleMode);
      } catch {
        // Navigate directly even if demo session call fails; target page handles fallback
      }
      navigate(nextPath);
      return;
    }
    navigate(`/login?next=${encodeURIComponent(nextPath)}`);
  };

  const quickAppLinks =
    roleMode === "apprentice"
      ? [
        { to: "/", label: "Overview" },
        { to: "/apprentice", label: "Dashboard" },
        { to: "/apprentice/assistant", label: "Assistant" },
        { to: "/library", label: "Library" },
        { to: "/trade", label: "Trades" },
      ]
      : [
        { to: "/", label: "Overview" },
        { to: "/master", label: "Workbench" },
        { to: "/master/record", label: "Record" },
        { to: "/library", label: "Library" },
        { to: "/trade", label: "Trades" },
      ];

  return (
    <>
      <header className="no-print kr-nav">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              className={`inline-flex shrink-0 items-center justify-center rounded-full border border-[#e2e0d6] bg-white px-3 py-1.5 text-xs font-medium text-[#10292d] transition hover:border-[#0f3238] ${variant === "landing" ? "md:hidden" : "lg:hidden"
                }`}
            >
              Menu
            </button>
            <Link to="/" className="group flex min-w-0 items-center gap-2.5">
              <KnowledgeVaultMark size={30} />
              <div className="min-w-0">
                <div className="truncate whitespace-nowrap text-[15px] font-semibold tracking-[-0.02em] text-[#10292d] sm:text-[15.5px]">
                  Knowledge Rescue
                </div>
                {variant === "app" && (
                  <div className="hidden text-[11px] text-[#66726f] xl:block">
                    Craft Preservation Platform
                  </div>
                )}
              </div>
            </Link>
          </div>

          {variant === "landing" ? (
            <nav aria-label="Primary sections" className="hidden items-center gap-6 md:flex">
              <a
                href="#workflow"
                className="text-sm font-medium text-[#66726f] transition hover:text-[#10292d]"
              >
                Workflow
              </a>
              <a
                href="#trades"
                className="text-sm font-medium text-[#66726f] transition hover:text-[#10292d]"
              >
                Five Trades
              </a>
              <a
                href="#languages"
                className="text-sm font-medium text-[#66726f] transition hover:text-[#10292d]"
              >
                Languages
              </a>
              <Link
                to="/library"
                className="text-sm font-medium text-[#66726f] transition hover:text-[#10292d]"
              >
                Library
              </Link>
            </nav>
          ) : (
            <nav aria-label="Workspace top links" className="hidden items-center gap-5 md:flex">
              {quickAppLinks.map((item) => {
                const active = isNavActivePath(location.pathname, item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`text-sm font-medium transition ${active
                      ? "text-[#10292d] underline decoration-[#8c7b33] decoration-2 underline-offset-8"
                      : "text-[#66726f] hover:text-[#10292d]"
                      }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            <div className="hidden items-center gap-1 rounded-full border border-[#e2e0d6] bg-white p-1 sm:flex">
              <button
                type="button"
                disabled={isApprenticeLocked}
                title={
                  isApprenticeLocked
                    ? "Server-enforced Apprentice account cannot switch to Master privileges"
                    : "Switch to Master / Reviewer workbench"
                }
                onClick={() => void handleSwitchRoleMode("master")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${roleMode === "master"
                  ? "bg-[#0f3238] text-white"
                  : "text-[#66726f] hover:text-[#10292d]"
                  }`}
              >
                Master View
              </button>
              <button
                type="button"
                onClick={() => void handleSwitchRoleMode("apprentice")}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${roleMode === "apprentice"
                  ? "bg-[#0f3238] text-white"
                  : "text-[#66726f] hover:text-[#10292d]"
                  }`}
              >
                Apprentice View
              </button>
            </div>

            {!round2DemoAccess && (
              <Link
                to="/login"
                className="inline-flex max-w-[130px] items-center gap-2 rounded-full border border-[#e2e0d6] bg-white px-3.5 py-1.5 text-xs font-medium text-[#10292d] transition hover:border-[#0f3238] sm:max-w-none"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${authUser ? "bg-[#2f7d57]" : "bg-[#8c7b33]"
                    }`}
                  aria-hidden="true"
                />
                <span className="truncate sm:hidden">
                  {authUser
                    ? authUser.full_name
                    : activeWorker && !activeWorker.is_demo
                      ? activeWorker.full_name
                      : "Sign In"}
                </span>
                <span className="hidden truncate sm:inline">
                  {authUser
                    ? `${authUser.full_name} (${authUser.auth_role.replace(/_/g, " ")})`
                    : activeWorker && !activeWorker.is_demo
                      ? activeWorker.full_name
                      : "Sign In"}
                </span>
              </Link>
            )}

            {variant === "landing" && (
              <button
                type="button"
                onClick={() => void handleOpenWorkbench()}
                className="kr-btn kr-btn-dark hidden !min-h-[38px] !px-4 text-xs sm:inline-flex sm:text-sm"
              >
                Open Workbench
              </button>
            )}
          </div>
        </div>
        <div ref={progressRef} className="kr-scroll-progress" aria-hidden="true" />
      </header>

      {drawerOpen && (
        <div
          className={`no-print fixed inset-0 z-50 flex ${variant === "landing" ? "md:hidden" : "lg:hidden"
            }`}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-[#0c2f35]/55 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-50 flex w-72 max-w-[85vw] flex-col border-r border-[#e2e0d6] bg-[#f5f4ee] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e2e0d6] pb-3.5">
              <div className="flex items-center gap-2">
                <KnowledgeVaultMark size={26} />
                <span className="text-sm font-semibold text-[#10292d]">Navigation</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-full border border-[#e2e0d6] bg-white px-3 py-1 text-xs font-medium text-[#10292d]"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex gap-1.5 rounded-full border border-[#e2e0d6] bg-white p-1">
              <button
                type="button"
                disabled={isApprenticeLocked}
                onClick={() => {
                  setDrawerOpen(false);
                  void handleSwitchRoleMode("master");
                }}
                className={`flex-1 rounded-full px-2.5 py-1.5 text-xs font-medium disabled:opacity-45 ${roleMode === "master" ? "bg-[#0f3238] text-white" : "text-[#66726f]"
                  }`}
              >
                Master
              </button>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void handleSwitchRoleMode("apprentice");
                }}
                className={`flex-1 rounded-full px-2.5 py-1.5 text-xs font-medium ${roleMode === "apprentice" ? "bg-[#0f3238] text-white" : "text-[#66726f]"
                  }`}
              >
                Apprentice
              </button>
            </div>

            <nav className="mt-4 flex-1 space-y-1 overflow-y-auto">
              {visibleNav.map((item) => {
                const active = isNavActivePath(location.pathname, item.to);
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setDrawerOpen(false)}
                    className={`block rounded-xl px-3.5 py-2 text-sm font-medium transition ${active
                      ? "bg-[#0f3238] text-white"
                      : "text-[#10292d] hover:bg-white"
                      }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}
    </>
  );
}

/**
 * Shared Teal Treasury footer across Landing and AppShell workspaces.
 */
export function SiteFooter() {
  return (
    <footer className="no-print border-t border-[#e2e0d6] bg-[#faf9f6] py-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#66726f] sm:px-6">
        <div className="flex items-center gap-2.5">
          <KnowledgeVaultMark size={22} />
          <span className="font-medium text-[#10292d]">Knowledge Rescue</span>
          <span>· Verified Skilled Trade Preservation</span>
        </div>
        <div className="flex flex-wrap gap-5">
          <Link to="/" className="hover:text-[#10292d]">
            Overview
          </Link>
          <Link to="/trade" className="hover:text-[#10292d]">
            Trade Profiles
          </Link>
          <Link to="/library" className="hover:text-[#10292d]">
            Knowledge Library
          </Link>
          <Link to="/settings/voice" className="hover:text-[#10292d]">
            Voice Settings
          </Link>
          <Link to="/settings/application" className="hover:text-[#10292d]">
            Diagnostics
          </Link>
        </div>
      </div>
    </footer>
  );
}
