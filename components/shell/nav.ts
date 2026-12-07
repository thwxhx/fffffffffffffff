import {
  Bell,
  BookOpen,
  Bug,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FilePlus2,
  GraduationCap,
  History,
  House,
  LayoutDashboard,
  Library,
  LifeBuoy,
  ListChecks,
  type LucideIcon,
  Megaphone,
  NotebookText,
  ScrollText,
  Settings,
  Shuffle,
  TrendingUp,
  User,
  UserCog,
  Users,
} from "lucide-react";
import type { Viewer } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: "unread";
}

export interface NavSection {
  id: string;
  label?: string;
  items: NavItem[];
}

/**
 * Navigation by role. This only decides what's *shown*; every CR/admin page and
 * action is also protected on the server and by database policies.
 */
export function navFor(viewer: Pick<Viewer, "role" | "isCr">): NavSection[] {
  const sections: NavSection[] = [
    {
      id: "main",
      items: [
        { href: "/", label: "Home", icon: House },
        { href: "/tasks", label: "Assignments", icon: ClipboardCheck },
        { href: "/calendar", label: "Calendar", icon: CalendarDays },
        { href: "/notes", label: "Notes", icon: NotebookText },
        { href: "/notifications", label: "Notifications", icon: Bell, badge: "unread" },
        { href: "/history", label: "Previous semesters", icon: History },
      ],
    },
  ];

  if (viewer.isCr) {
    sections.push({
      id: "cr",
      label: "Class rep",
      items: [
        { href: "/cr", label: "CR overview", icon: LayoutDashboard },
        { href: "/cr/assignments", label: "Manage assignments", icon: ClipboardList },
        { href: "/cr/assignments/new", label: "Create assignment", icon: FilePlus2 },
        { href: "/cr/progress", label: "Class progress", icon: TrendingUp },
        { href: "/cr/notify", label: "Send notification", icon: Megaphone },
        { href: "/cr/notes", label: "Manage notes", icon: BookOpen },
        { href: "/cr/subjects", label: "Subjects", icon: Library },
        { href: "/cr/semester", label: "Semester", icon: GraduationCap },
      ],
    });
  }

  if (viewer.role === "admin") {
    sections.push({
      id: "admin",
      label: "Administration",
      items: [
        { href: "/admin", label: "Admin overview", icon: LayoutDashboard },
        { href: "/admin/students", label: "Students", icon: Users },
        { href: "/admin/reps", label: "Class reps", icon: UserCog },
        { href: "/admin/classes", label: "Classes & subjects", icon: GraduationCap },
        { href: "/admin/assignments", label: "All assignments", icon: ListChecks },
        { href: "/admin/requests", label: "Class change requests", icon: Shuffle },
        { href: "/admin/bugs", label: "Bug reports", icon: Bug },
        { href: "/admin/activity", label: "Activity log", icon: ScrollText },
        { href: "/admin/settings", label: "Settings", icon: Settings },
      ],
    });
  }

  sections.push({
    id: "account",
    items: [
      { href: "/profile", label: "Profile", icon: User },
      { href: "/help", label: "Help & support", icon: LifeBuoy },
    ],
  });

  return sections;
}

/** Mobile bottom bar: the four student destinations used most, plus "More". */
export const MOBILE_TABS: NavItem[] = [
  { href: "/", label: "Home", icon: House },
  { href: "/tasks", label: "Tasks", icon: ClipboardCheck },
  { href: "/calendar", label: "Calendar", icon: CalendarDays },
  { href: "/notes", label: "Notes", icon: NotebookText },
];

export function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/cr" || href === "/admin") return pathname === href;
  return pathname === href || pathname.startsWith(href + "/");
}

/** The single nav item for this page: the longest href that matches. */
export function activeItem(pathname: string, sections: NavSection[]) {
  let best: NavItem | undefined;
  for (const s of sections)
    for (const i of s.items)
      if (isActive(pathname, i.href) && (!best || i.href.length > best.href.length)) best = i;
  return best;
}

/** Page title for the top bar. */
const EXTRA_TITLES: Record<string, string> = { "/search": "Search" };

export function titleFor(pathname: string, sections: NavSection[]) {
  return activeItem(pathname, sections)?.label ?? EXTRA_TITLES[pathname] ?? "NotCooked";
}
