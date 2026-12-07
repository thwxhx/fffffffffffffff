import { CalendarDays, CircleAlert, CircleCheck, Clock3 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DashboardStats } from "@/lib/deadlines";

/** The four summary tiles. Every sub-line is computed from the student's own data. */
export function StatTiles({ s }: { s: DashboardStats }) {
  const tiles = [
    {
      label: "Completed",
      value: s.completed,
      note: s.completedThisWeek ? `${s.completedThisWeek} this week` : "None this week yet",
      icon: CircleCheck,
      tint: "bg-tint-green",
      iconCls: "text-success",
    },
    {
      label: "Pending",
      value: s.pending,
      note: s.dueIn48h ? `${s.dueIn48h} due in 48 hours` : "Nothing due in 48 hours",
      icon: Clock3,
      tint: "bg-tint-blue",
      iconCls: "text-info",
    },
    {
      label: "Overdue",
      value: s.overdue,
      note: s.overdue ? "Past the deadline" : "All on time",
      icon: CircleAlert,
      tint: "bg-tint-red",
      iconCls: "text-danger",
    },
    {
      label: "This week",
      value: s.dueThisWeek,
      note: "Due in the next 7 days",
      icon: CalendarDays,
      tint: "bg-tint-sage",
      iconCls: "text-accent-strong",
    },
  ];

  return (
    <ul className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {tiles.map((t) => (
        <li key={t.label} className={cn("rounded-[var(--radius-card)] p-4 sm:p-5", t.tint)}>
          <div className="flex items-center gap-3">
            <t.icon className={cn("size-7 shrink-0 sm:size-8", t.iconCls)} strokeWidth={2} aria-hidden />
            <span className="tnum text-[26px] leading-none font-semibold tracking-[-0.02em] sm:text-[28px]">{t.value}</span>
          </div>
          <p className="mt-3 text-[14px] font-medium">{t.label}</p>
          <p className="mt-0.5 text-[12.5px] text-muted">{t.note}</p>
        </li>
      ))}
    </ul>
  );
}
