"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { signOut } from "@/lib/auth/actions";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import type { Viewer } from "@/lib/types";
import { activeItem, type NavSection } from "./nav";
import { ThemeSwitch } from "./theme-switch";
import { UserAvatar } from "./user-avatar";

export function roleLabel(v: Pick<Viewer, "role" | "isCr">) {
  if (v.role === "admin") return "Admin";
  return v.isCr ? "Class rep" : "Student";
}

export function Sidebar({
  sections,
  viewer,
  unread,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}: {
  sections: NavSection[];
  viewer: Viewer;
  unread: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const current = activeItem(pathname, sections)?.href;

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className={cn("flex h-16 items-center", collapsed ? "justify-center px-2" : "justify-between pr-2 pl-5")}>
        <Link href="/" onClick={onNavigate} aria-label="NotCooked home">
          {collapsed ? <Logo variant="icon" height={34} priority /> : <Logo variant="row" height={38} priority />}
        </Link>
        {onToggleCollapse && !collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="inline-flex size-8 items-center justify-center rounded-md text-faint hover:bg-accent-wash hover:text-fg"
          >
            <PanelLeftClose className="size-[18px]" />
          </button>
        )}
      </div>

      <nav aria-label="Main" className="scrollbar-none flex-1 overflow-y-auto px-3 pt-2 pb-4">
        {sections.map((section, si) => (
          <div key={section.id} className={cn(si > 0 && "mt-3 border-t border-line pt-3")}>
            {section.label && !collapsed && (
              <p className="px-3 pt-1 pb-1.5 text-[11px] font-semibold tracking-[0.06em] text-faint uppercase">
                {section.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = item.href === current;
                const count = item.badge === "unread" ? unread : 0;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={cn(
                        "group relative flex h-10 items-center gap-3 rounded-[10px] text-[14px] transition-colors",
                        collapsed ? "justify-center" : "px-3",
                        active
                          ? "bg-accent-soft font-semibold text-fg"
                          : "text-fg/80 hover:bg-accent-wash hover:text-fg",
                      )}
                    >
                      <Icon
                        className={cn("size-[19px] shrink-0", active ? "text-accent-strong" : "text-fg/65 group-hover:text-fg")}
                        strokeWidth={active ? 2.1 : 1.8}
                        aria-hidden
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                      {count > 0 &&
                        (collapsed ? (
                          <span className="absolute top-2 right-2.5 size-2 rounded-full bg-danger" aria-label={`${count} unread`} />
                        ) : (
                          <span className="tnum ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold text-white">
                            {count > 99 ? "99+" : count}
                          </span>
                        ))}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("border-t border-line", collapsed ? "space-y-2 p-2" : "space-y-3 p-3")}>
        {collapsed ? (
          <div className="flex flex-col items-center gap-1">
            <ThemeSwitch compact />
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="inline-flex size-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
              >
                <PanelLeftOpen className="size-[18px]" />
              </button>
            )}
          </div>
        ) : (
          <ThemeSwitch />
        )}
        <Link
          href="/profile"
          onClick={onNavigate}
          title={collapsed ? viewer.fullName : undefined}
          className={cn(
            "flex items-center gap-3 rounded-[10px] hover:bg-accent-wash",
            collapsed ? "justify-center p-1" : "p-2",
          )}
        >
          <UserAvatar name={viewer.fullName} size={collapsed ? 34 : 38} />
          {!collapsed && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{viewer.fullName}</span>
                <span className="block truncate text-[12px] text-muted">
                  {viewer.className} · {roleLabel(viewer)}
                </span>
              </span>
              <ChevronRight className="size-4 text-faint" aria-hidden />
            </>
          )}
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            title={collapsed ? "Sign out" : undefined}
            aria-label="Sign out"
            className={cn("flex h-9 w-full items-center gap-3 rounded-[10px] text-[13.5px] text-muted hover:bg-accent-wash hover:text-fg", collapsed ? "justify-center" : "px-3")}
          >
            <LogOut className="size-[18px]" aria-hidden />
            {!collapsed && "Sign out"}
          </button>
        </form>
      </div>
    </div>
  );
}
