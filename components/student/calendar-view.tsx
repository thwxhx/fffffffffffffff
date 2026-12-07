"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { PriorityBadge, StatusBadge } from "@/components/dashboard/assignment-list";
import { Button } from "@/components/ui/button";
import { PageHeader, PageSkeleton } from "@/components/ui/page-header";
import { TaskCheck } from "@/components/ui/task-check";
import { dayStates, monthGrid, WEEKDAYS } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { localDayKey } from "@/lib/deadlines";
import type { StudentAssignment } from "@/lib/types";
import { useHydrated, useStudentData } from "./student-data";

const monthFmt = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long" });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function parseKey(key: string | undefined) {
  const m = key?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function CalendarView({ initialDate }: { initialDate?: string }) {
  return useHydrated() ? <Calendar initialDate={initialDate} /> : <PageSkeleton rows={5} />;
}

function Calendar({ initialDate }: { initialDate?: string }) {
  const { now, items, toggle } = useStudentData();
  const start = parseKey(initialDate) ?? now;
  const [cursor, setCursor] = useState({ y: start.getFullYear(), m: start.getMonth() });
  const [selected, setSelected] = useState(localDayKey(start));

  // Recomputed from this student's own items, so colours follow every tick/untick.
  const states = useMemo(() => dayStates(items), [items]);
  const byDay = useMemo(() => {
    const m = new Map<string, StudentAssignment[]>();
    for (const a of items) {
      const k = localDayKey(new Date(a.dueAt));
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    for (const list of m.values()) list.sort((a, b) => a.dueAt.localeCompare(b.dueAt));
    return m;
  }, [items]);

  const weeks = monthGrid(cursor.y, cursor.m);
  const todayKey = localDayKey(now);
  const shift = (d: number) =>
    setCursor(({ y, m }) => {
      const n = new Date(y, m + d, 1);
      return { y: n.getFullYear(), m: n.getMonth() };
    });
  const goToday = () => {
    setCursor({ y: now.getFullYear(), m: now.getMonth() });
    setSelected(todayKey);
  };
  const select = (d: Date) => {
    setSelected(localDayKey(d));
    if (d.getMonth() !== cursor.m) setCursor({ y: d.getFullYear(), m: d.getMonth() });
    const url = new URL(window.location.href);
    url.searchParams.set("date", localDayKey(d));
    window.history.replaceState(null, "", url);
  };

  const selDate = parseKey(selected)!;
  const dayItems = byDay.get(selected) ?? [];

  return (
    <div className="mx-auto max-w-[1240px]">
      <PageHeader title="Calendar" description="Deadlines for your assignments. Red: something still pending. Green: all done." />

      <div className="grid grid-cols-1 gap-5 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 rounded-[var(--radius-card)] border border-line bg-surface">
          <header className="flex items-center gap-2 border-b border-line px-4 py-3 sm:px-5">
            <h2 className="text-[16px] font-semibold" aria-live="polite">
              {monthFmt.format(new Date(cursor.y, cursor.m, 1))}
            </h2>
            <div className="ml-auto flex items-center gap-1">
              <Button variant="secondary" size="sm" onClick={goToday}>
                Today
              </Button>
              <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
                <ChevronLeft className="size-[18px]" />
              </button>
              <button type="button" onClick={() => shift(1)} aria-label="Next month" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
                <ChevronRight className="size-[18px]" />
              </button>
            </div>
          </header>

          <div role="grid" aria-label="Month">
            <div role="row" className="grid grid-cols-7 border-b border-line">
              {WEEKDAYS.map((d) => (
                <span key={d} role="columnheader" className="py-2 text-center text-[12px] font-medium text-muted">
                  {d}
                </span>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div role="row" key={wi} className="grid grid-cols-7 border-b border-line last:border-b-0">
                {week.map((d) => {
                  const key = localDayKey(d);
                  const inMonth = d.getMonth() === cursor.m;
                  const st = states.get(key);
                  const list = byDay.get(key) ?? [];
                  const isSel = key === selected;
                  const isToday = key === todayKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="gridcell"
                      aria-selected={isSel}
                      aria-label={`${dayFmt.format(d)}: ${list.length ? `${list.length} due${st === "pending" ? ", some pending" : ", all done"}` : "nothing due"}`}
                      onClick={() => select(d)}
                      className={cn(
                        "group relative flex min-h-[52px] flex-col items-center gap-1 border-r border-line p-1 text-left last:border-r-0 sm:min-h-[96px] sm:items-stretch sm:p-1.5",
                        !inMonth && "bg-surface-2/60",
                        isSel ? "bg-accent-wash" : "hover:bg-surface-2",
                      )}
                    >
                      <span
                        className={cn(
                          "tnum inline-flex size-8 items-center justify-center rounded-full text-[13px] sm:size-7",
                          !inMonth && "text-faint",
                          st === "pending" && "bg-tint-red font-semibold text-danger",
                          st === "done" && "bg-tint-green font-semibold text-success",
                          isToday && "ring-2 ring-accent",
                        )}
                      >
                        {d.getDate()}
                      </span>
                      {/* Desktop: first two titles. Phone: a count dot. */}
                      <span className="hidden w-full space-y-0.5 sm:block">
                        {list.slice(0, 2).map((a) => (
                          <span
                            key={a.id}
                            className={cn(
                              "block truncate rounded px-1.5 py-0.5 text-[11.5px]",
                              a.status === "completed" ? "bg-tint-green text-success line-through decoration-success/40" : "bg-tint-red text-danger",
                            )}
                          >
                            {a.title}
                          </span>
                        ))}
                        {list.length > 2 && <span className="block px-1.5 text-[11px] text-muted">+{list.length - 2} more</span>}
                      </span>
                      {list.length > 0 && (
                        <span className="tnum text-[10.5px] font-medium text-muted sm:hidden">{list.length}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        <section aria-live="polite" className="min-w-0">
          <h2 className="text-[15px] font-semibold">{selected === todayKey ? "Today" : dayFmt.format(selDate)}</h2>
          <p className="text-[13px] text-muted">
            {dayItems.length === 0
              ? "Nothing due on this day."
              : `${dayItems.length} due · ${dayItems.filter((a) => a.status === "completed").length} done`}
          </p>
          <ul className="mt-3 space-y-2">
            {dayItems.map((a) => (
              <li key={a.id} className="flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3">
                <span className="pt-0.5">
                  <TaskCheck
                    checked={a.status === "completed"}
                    onToggle={() => toggle(a)}
                    label={a.status === "completed" ? `Mark "${a.title}" as not done` : `Mark "${a.title}" as done`}
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/tasks/${a.id}`} className={cn("block text-[14px] font-medium hover:text-accent-strong", a.status === "completed" && "text-muted line-through decoration-faint/70")}>
                    {a.title}
                  </Link>
                  <p className="mt-0.5 text-[12.5px] text-muted">
                    {a.subject.name} · {timeFmt.format(new Date(a.dueAt))}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <StatusBadge a={a} now={now} />
                    {a.priority !== "normal" && <PriorityBadge p={a.priority} />}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
