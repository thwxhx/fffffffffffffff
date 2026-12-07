/** "How cooked are you?" — levels and settings are admin-configured (app_settings + meme_levels). */

export interface MemeLevel {
  id: string;
  minPending: number;
  maxPending: number | null; // null = and above
  label: string;
  imageUrl: string | null;
  isDefault?: boolean;
}

export interface MemeSettings {
  enabled: boolean;
  autoEnabled: boolean;
  autoThreshold: number; // pending tasks due inside the window
  autoWindowHours: number;
}

export const DEFAULT_MEME_SETTINGS: MemeSettings = {
  enabled: true,
  autoEnabled: true,
  autoThreshold: 4,
  autoWindowHours: 48,
};

/** Level for the student's overall pending count (overdue included). */
export function levelFor(levels: MemeLevel[], pending: number): MemeLevel | null {
  const match = levels.find((l) => pending >= l.minPending && (l.maxPending === null || pending <= l.maxPending));
  return match ?? levels.find((l) => l.isDefault) ?? null;
}

/** Pending tasks whose deadline is between now and now + window (overdue ones excluded). */
export function dueInWindow(items: { status: string; dueAt: string }[], now: Date, hours: number) {
  const end = now.getTime() + hours * 3_600_000;
  return items.filter((a) => {
    if (a.status !== "pending") return false;
    const t = new Date(a.dueAt).getTime();
    return t >= now.getTime() && t <= end;
  }).length;
}
