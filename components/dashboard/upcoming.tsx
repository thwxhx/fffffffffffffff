import Link from "next/link";
import { cn } from "@/lib/cn";
import { deadlineState, formatDue } from "@/lib/deadlines";
import type { StudentAssignment } from "@/lib/types";

const DOT = {
  overdue: "bg-danger",
  today: "bg-accent",
  tomorrow: "bg-warning",
  week: "bg-faint",
  later: "bg-faint",
  completed: "bg-success",
} as const;

/** Overdue + anything pending in the next 7 days, soonest first. */
export function upcomingOf(items: StudentAssignment[], now: Date) {
  const limit = now.getTime() + 7 * 86_400_000;
  return items
    .filter((a) => a.status === "pending" && new Date(a.dueAt).getTime() <= limit)
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
}

export function UpcomingList({ items, now, max = 5 }: { items: StudentAssignment[]; now: Date; max?: number }) {
  const list = upcomingOf(items, now).slice(0, max);
  if (!list.length) return <p className="py-6 text-center text-[13.5px] text-muted">Nothing due in the next 7 days.</p>;
  return (
    <ul>
      {list.map((a) => {
        const st = deadlineState(a, now);
        return (
          <li key={a.id}>
            <Link href={`/tasks/${a.id}`} className="group flex items-center gap-3 py-2.5 text-[14px]">
              <span className={cn("size-2 shrink-0 rounded-full", DOT[st])} aria-hidden />
              <span className="min-w-0 flex-1 truncate group-hover:text-accent-strong">{a.title}</span>
              <span
                className={cn(
                  "tnum shrink-0 text-[13px]",
                  st === "overdue" ? "font-medium text-danger" : st === "today" ? "font-medium text-accent-strong" : "text-muted",
                )}
              >
                {st === "overdue" ? "Overdue" : formatDue(a.dueAt, now, false)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
