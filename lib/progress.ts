import type { CrAssignment, RosterStudent } from "./types";

export interface AssignmentProgress {
  eligible: RosterStudent[];
  completed: number;
  pending: number;
  /** Pending and past the deadline. */
  missed: number;
  late: number;
  pct: number;
}

/** Who the assignment is for: the whole class, or only its recipients. */
export function eligibleFor(a: CrAssignment, roster: RosterStudent[]) {
  if (a.audience === "class") return roster;
  const ids = new Set(a.recipientIds);
  return roster.filter((s) => ids.has(s.id));
}

export function progressOf(a: CrAssignment, roster: RosterStudent[], now: Date): AssignmentProgress {
  const eligible = eligibleFor(a, roster);
  // Without permission to see individuals, the database supplies totals instead.
  if (a.stats && Object.keys(a.completions).length === 0) {
    const { completed, missed, late } = a.stats;
    const total = a.stats.eligible;
    return { eligible, completed, pending: total - completed, missed, late, pct: total ? Math.round((completed / total) * 100) : 0 };
  }
  const due = new Date(a.dueAt).getTime();
  let completed = 0, late = 0;
  for (const s of eligible) {
    const at = a.completions[s.id];
    if (at) {
      completed++;
      if (new Date(at).getTime() > due) late++;
    }
  }
  const pending = eligible.length - completed;
  return {
    eligible,
    completed,
    pending,
    missed: due < now.getTime() ? pending : 0,
    late,
    pct: eligible.length ? Math.round((completed / eligible.length) * 100) : 0,
  };
}
