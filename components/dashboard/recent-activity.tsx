import { BellRing, CalendarClock, CircleCheck, FilePlus2, Megaphone } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/deadlines";
import type { ActivityItem, ActivityKind } from "@/lib/types";

const ICON: Record<ActivityKind, { icon: typeof CircleCheck; cls: string }> = {
  completed: { icon: CircleCheck, cls: "text-success" },
  announcement: { icon: Megaphone, cls: "text-fg/70" },
  reminder: { icon: BellRing, cls: "text-warning" },
  deadline: { icon: CalendarClock, cls: "text-info" },
  new_assignment: { icon: FilePlus2, cls: "text-accent-strong" },
};

export function RecentActivity({ items, now }: { items: ActivityItem[]; now: Date }) {
  if (!items.length) return <p className="py-6 text-center text-[13.5px] text-muted">No activity yet.</p>;
  return (
    <ul>
      {items.map((it) => {
        const { icon: Icon, cls } = ICON[it.kind];
        return (
          <li key={it.id} className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
            <Icon className={cn("mt-px size-[18px] shrink-0", cls)} strokeWidth={2} aria-hidden />
            <p className="min-w-0 flex-1 text-[13.5px] leading-snug">{it.text}</p>
            <time dateTime={it.at} className="shrink-0 pt-px text-[12px] whitespace-nowrap text-muted">
              {formatRelative(it.at, now)}
            </time>
          </li>
        );
      })}
    </ul>
  );
}
