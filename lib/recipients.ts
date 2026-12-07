import type { RosterStudent } from "./types";

/**
 * Recipient selection shared by targeted assignments and notifications.
 *
 * A selection is: individually picked students + roll-number ranges − students
 * removed by hand. Resolving it against the roster de-duplicates overlaps and
 * ignores anyone not in the class. The server repeats this resolution with the
 * real roster; the client's list is never trusted on its own.
 */
export interface RollRange {
  from: number;
  to: number;
}

export interface Selection {
  individuals: string[];
  ranges: RollRange[];
  excluded: string[];
}

export const EMPTY_SELECTION: Selection = { individuals: [], ranges: [], excluded: [] };

export function resolveSelection(sel: Selection, roster: RosterStudent[]): RosterStudent[] {
  const ids = new Set(sel.individuals);
  for (const s of roster) if (sel.ranges.some((r) => s.rollNo >= r.from && s.rollNo <= r.to)) ids.add(s.id);
  for (const id of sel.excluded) ids.delete(id);
  return roster.filter((s) => ids.has(s.id)).sort((a, b) => a.rollNo - b.rollNo);
}

/** Parse "From"/"To" inputs. Returns an error message or the range. */
export function parseRange(fromRaw: string, toRaw: string): RollRange | string {
  const from = Number(fromRaw.trim());
  const to = Number(toRaw.trim() || fromRaw.trim());
  if (!fromRaw.trim()) return "Enter a starting roll number.";
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) return "Roll numbers must be whole numbers from 1.";
  if (from > to) return "The starting roll number can't be greater than the ending one.";
  return { from, to };
}

/** Merge overlapping/adjacent ranges so the chips stay tidy: 1–10 + 5–15 → 1–15. */
export function mergeRanges(ranges: RollRange[]): RollRange[] {
  const sorted = [...ranges].sort((a, b) => a.from - b.from);
  const out: RollRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.from <= last.to + 1) last.to = Math.max(last.to, r.to);
    else out.push({ ...r });
  }
  return out;
}

export function addStudent(sel: Selection, id: string): Selection {
  return {
    ...sel,
    individuals: sel.individuals.includes(id) ? sel.individuals : [...sel.individuals, id],
    excluded: sel.excluded.filter((x) => x !== id),
  };
}

export function removeStudent(sel: Selection, id: string, roster: RosterStudent[]): Selection {
  const s = roster.find((x) => x.id === id);
  const inRange = !!s && sel.ranges.some((r) => s.rollNo >= r.from && s.rollNo <= r.to);
  return {
    ...sel,
    individuals: sel.individuals.filter((x) => x !== id),
    excluded: inRange && !sel.excluded.includes(id) ? [...sel.excluded, id] : sel.excluded,
  };
}

export const rangeLabel = (r: RollRange) => (r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`);
