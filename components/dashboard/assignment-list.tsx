"use client";

import Link from "next/link";
import { Check, ChevronRight, CircleAlert, Flame } from "lucide-react";
import { Badge, type Tone } from "@/components/ui/badge";
import { TaskCheck } from "@/components/ui/task-check";
import { cn } from "@/lib/cn";
import { dayDiff, deadlineState, formatDue, type DeadlineState } from "@/lib/deadlines";
import { CATEGORY_LABEL, type Priority, type StudentAssignment } from "@/lib/types";

const STATUS: Record<DeadlineState, { label: (a: StudentAssignment, now: Date) => string; tone: Tone }> = {
  completed: { label: () => "Completed", tone: "green" },
  overdue: { label: () => "Overdue", tone: "red" },
  today: { label: () => "Due today", tone: "amber" },
  tomorrow: { label: () => "Due tomorrow", tone: "amber" },
  week: {
    label: (a, now) => `In ${dayDiff(new Date(a.dueAt), now)} days`, // calendar days, not 24h blocks
    tone: "neutral",
  },
  later: { label: () => "Upcoming", tone: "neutral" },
};

export function StatusBadge({ a, now }: { a: StudentAssignment; now: Date }) {
  const st = deadlineState(a, now);
  const s = STATUS[st];
  const icon =
    st === "completed" ? <Check className="size-3.5" strokeWidth={2.4} /> :
    st === "overdue" ? <CircleAlert className="size-3.5" strokeWidth={2.2} /> : null;
  return (
    <Badge tone={s.tone} icon={icon}>
      {s.label(a, now)}
    </Badge>
  );
}

export function PriorityBadge({ p }: { p: Priority }) {
  if (p === "urgent")
    return (
      <Badge tone="red" icon={<Flame className="size-3.5" strokeWidth={2.2} />}>
        Urgent
      </Badge>
    );
  if (p === "important")
    return (
      <Badge tone="amber" icon={<CircleAlert className="size-3.5" strokeWidth={2.2} />}>
        Important
      </Badge>
    );
  return <Badge tone="neutral">Normal</Badge>;
}

/** Pending first (soonest / overdue at the top), completed last. */
export function sortForList(items: StudentAssignment[]) {
  return [...items].sort((a, b) => {
    if (a.status !== b.status) return a.status === "pending" ? -1 : 1;
    const d = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    return a.status === "pending" ? d : -d;
  });
}

export function AssignmentList({
  items,
  now,
  onToggle,
  empty,
}: {
  items: StudentAssignment[];
  now: Date;
  onToggle: (a: StudentAssignment) => void;
  empty: React.ReactNode;
}) {
  if (!items.length) return <div className="py-10 text-center text-[14px] text-muted">{empty}</div>;

  return (
    <div role="table" aria-label="Assignments" className="text-[14px]">
      {/* column headings, desktop only */}
      <div
        role="row"
        className="hidden grid-cols-[28px_minmax(0,1fr)_128px_118px_104px_20px] items-center gap-4 border-b border-line pb-2.5 text-[13px] font-medium text-muted md:grid"
      >
        <span role="columnheader"><span className="sr-only">Done</span></span>
        <span role="columnheader">Title</span>
        <span role="columnheader">Due date</span>
        <span role="columnheader">Status</span>
        <span role="columnheader">Priority</span>
        <span role="columnheader"><span className="sr-only">Open</span></span>
      </div>

      <ul>
        {items.map((a) => {
          const done = a.status === "completed";
          const overdue = deadlineState(a, now) === "overdue";
          return (
            <li
              key={a.id}
              role="row"
              className="group grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-3 last:border-b-0 md:grid-cols-[28px_minmax(0,1fr)_128px_118px_104px_20px] md:gap-x-4"
            >
              <span role="cell" className="flex items-center justify-center">
                <TaskCheck
                  checked={done}
                  onToggle={() => onToggle(a)}
                  label={done ? `Mark "${a.title}" as not done` : `Mark "${a.title}" as done`}
                />
              </span>

              <Link href={`/tasks/${a.id}`} role="cell" className="min-w-0">
                <span
                  className={cn(
                    "line-clamp-2 font-medium group-hover:text-accent-strong md:block md:truncate",
                    done && "text-muted line-through decoration-faint/70",
                  )}
                >
                  {a.title}
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] text-muted">
                  {a.subject.name} · {CATEGORY_LABEL[a.category]}
                  <span className="md:hidden"> · {formatDue(a.dueAt, now, false)}</span>
                </span>
              </Link>

              <span role="cell" className={cn("tnum hidden md:block", overdue ? "text-danger" : "text-fg/85")}>
                {formatDue(a.dueAt, now)}
              </span>
              <span role="cell" className="justify-self-end md:justify-self-start">
                <StatusBadge a={a} now={now} />
              </span>
              <span role="cell" className="hidden md:block">
                <PriorityBadge p={a.priority} />
              </span>
              <Link
                href={`/tasks/${a.id}`}
                aria-label={`Open ${a.title}`}
                role="cell"
                className="hidden size-6 items-center justify-center rounded text-faint hover:text-fg md:inline-flex"
              >
                <ChevronRight className="size-4" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
