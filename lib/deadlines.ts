import type { StudentAssignment } from "./types";

export type DeadlineState = "completed" | "overdue" | "today" | "tomorrow" | "week" | "later";

const DAY = 86_400_000;

/** Midnight of the viewer's local day, as epoch ms. */
function startOfLocalDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Whole local calendar days from `now` to `due` (0 = same day, 1 = tomorrow). */
export function dayDiff(due: Date, now: Date) {
  return Math.round((startOfLocalDay(due) - startOfLocalDay(now)) / DAY);
}

export function deadlineState(a: Pick<StudentAssignment, "status" | "dueAt">, now: Date): DeadlineState {
  if (a.status === "completed") return "completed";
  const due = new Date(a.dueAt);
  if (due.getTime() < now.getTime()) return "overdue";
  const d = dayDiff(due, now);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d <= 7) return "week";
  return "later";
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" });

/** "Today, 11:59 PM" · "Tomorrow, 5:00 PM" · "Fri, 11:59 PM" · "12 Dec" · "Yesterday" */
export function formatDue(iso: string, now: Date, withTime = true) {
  const due = new Date(iso);
  const d = dayDiff(due, now);
  const t = withTime ? `, ${timeFmt.format(due)}` : "";
  if (d === 0) return `Today${t}`;
  if (d === 1) return `Tomorrow${t}`;
  if (d === -1) return "Yesterday";
  if (d > 1 && d < 7) return `${dayFmt.format(due)}${t}`;
  return dateFmt.format(due);
}

export function formatRelative(iso: string, now: Date) {
  const s = Math.round((now.getTime() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return dateFmt.format(new Date(iso));
}

/** Local YYYY-MM-DD key, used to bucket deadlines on the calendar. */
export function localDayKey(d: Date) {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export interface DashboardStats {
  completed: number;
  completedThisWeek: number;
  pending: number;
  dueIn48h: number;
  overdue: number;
  dueThisWeek: number;
  total: number;
}

export function computeStats(items: StudentAssignment[], now: Date): DashboardStats {
  const weekAgo = now.getTime() - 7 * DAY;
  const in48 = now.getTime() + 2 * DAY;
  const in7 = now.getTime() + 7 * DAY;
  let completed = 0, completedThisWeek = 0, pending = 0, dueIn48h = 0, overdue = 0, dueThisWeek = 0;
  for (const a of items) {
    const due = new Date(a.dueAt).getTime();
    if (a.status === "completed") {
      completed++;
      if (a.completedAt && new Date(a.completedAt).getTime() >= weekAgo) completedThisWeek++;
      continue;
    }
    pending++;
    if (due < now.getTime()) overdue++;
    else {
      if (due <= in48) dueIn48h++;
      if (due <= in7) dueThisWeek++;
    }
  }
  return { completed, completedThisWeek, pending, dueIn48h, overdue, dueThisWeek, total: items.length };
}
