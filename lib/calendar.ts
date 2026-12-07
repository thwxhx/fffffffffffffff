import { localDayKey } from "./deadlines";
import type { StudentAssignment } from "./types";

export type DayState = "pending" | "done" | "none";

/**
 * Red/green state per local day for ONE student's own assignments:
 * red if anything due that day is still pending, green only if every one is completed.
 */
export function dayStates(items: StudentAssignment[]) {
  const map = new Map<string, DayState>();
  for (const a of items) {
    const key = localDayKey(new Date(a.dueAt));
    const prev = map.get(key);
    if (a.status === "pending") map.set(key, "pending");
    else if (prev !== "pending") map.set(key, "done");
  }
  return map;
}

/** Weeks (Sunday first) covering the month, with leading/trailing days from neighbours. */
export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const weeks: Date[][] = [];
  const cur = new Date(start);
  do {
    const week: Date[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cur));
      cur.setDate(cur.getDate() + 1);
    }
    weeks.push(week);
  } while (cur.getMonth() === month);
  return weeks;
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
