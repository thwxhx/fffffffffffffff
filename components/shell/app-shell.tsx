"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { Viewer } from "@/lib/types";
import { isActive, MOBILE_TABS, navFor, titleFor } from "./nav";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

/* Sidebar collapsed state, remembered per browser. */
const KEY = "nc-sidebar-collapsed";
const listeners = new Set<() => void>();
function readCollapsed() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
function writeCollapsed(v: boolean) {
  try {
    localStorage.setItem(KEY, v ? "1" : "0");
  } catch {}
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function AppShell({
  viewer,
  unread,
  banner,
  children,
}: {
  viewer: Viewer;
  unread: number;
  banner?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const sections = useMemo(() => navFor(viewer), [viewer]);
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const title = titleFor(pathname, sections);
  const moreActive = !MOBILE_TABS.some((t) => isActive(pathname, t.href));

  return (
    <div className="min-h-dvh lg:flex">
      <a href="#main" className="sr-only z-[60] rounded-md bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Skip to content
      </a>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 border-r border-line transition-[width] duration-200 lg:block",
          collapsed ? "w-[76px]" : "w-[252px]",
        )}
      >
        <Sidebar
          sections={sections}
          viewer={viewer}
          unread={unread}
          collapsed={collapsed}
          onToggleCollapse={() => writeCollapsed(!collapsed)}
        />
      </aside>

      <div className="min-w-0 flex-1">
        {banner}
        <Topbar viewer={viewer} unread={unread} title={title} />
        <main id="main" tabIndex={-1} className="px-4 pt-4 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-1 lg:pb-12">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5">
          {MOBILE_TABS.map((t) => {
            const active = isActive(pathname, t.href);
            const Icon = t.icon;
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                    active ? "text-accent-strong" : "text-muted",
                  )}
                >
                  <span className={cn("flex h-7 w-12 items-center justify-center rounded-full transition-colors", active && "bg-accent-soft")}>
                    <Icon className="size-[20px]" strokeWidth={active ? 2.1 : 1.8} aria-hidden />
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-expanded={drawerOpen}
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                moreActive ? "text-accent-strong" : "text-muted",
              )}
            >
              <span className={cn("relative flex h-7 w-12 items-center justify-center rounded-full", moreActive && "bg-accent-soft")}>
                <Menu className="size-[20px]" strokeWidth={1.8} aria-hidden />
                {unread > 0 && <span className="absolute top-0.5 right-2.5 size-2 rounded-full bg-danger" />}
              </span>
              More
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile drawer with the full navigation */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button
            type="button"
            aria-label="Close menu"
            onClick={closeDrawer}
            className="absolute inset-0 bg-black/35 [animation:nc-fade-in_160ms_ease-out]"
          />
          <div className="absolute inset-y-0 left-0 w-[min(300px,86vw)] shadow-pop [animation:nc-reveal_180ms_ease-out]">
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Close menu"
              className="absolute top-4 right-3 z-10 inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2"
            >
              <X className="size-5" />
            </button>
            <Sidebar sections={sections} viewer={viewer} unread={unread} onNavigate={closeDrawer} />
          </div>
        </div>
      )}
    </div>
  );
}
