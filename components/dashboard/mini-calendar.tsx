"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { dayStates, monthGrid, WEEKDAYS } from "@/lib/calendar";
import { cn } from "@/lib/cn";
import { localDayKey } from "@/lib/deadlines";
import type { StudentAssignment } from "@/lib/types";

const monthFmt = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

export function MiniCalendar({ items, now }: { items: StudentAssignment[]; now: Date }) {
  const [cursor, setCursor] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const states = useMemo(() => dayStates(items), [items]);
  const weeks = monthGrid(cursor.y, cursor.m);
  const todayKey = localDayKey(now);

  const shift = (d: number) =>
    setCursor(({ y, m }) => {
      const n = new Date(y, m + d, 1);
      return { y: n.getFullYear(), m: n.getMonth() };
    });

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
          <ChevronLeft className="size-4" />
        </button>
        <p className="text-[14px] font-semibold" aria-live="polite">
          {monthFmt.format(new Date(cursor.y, cursor.m, 1))}
        </p>
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div role="grid" className="grid grid-cols-7 gap-y-0.5 text-center">
        {WEEKDAYS.map((d) => (
          <span key={d} role="columnheader" className="pb-1 text-[11.5px] font-medium text-muted">
            {d}
          </span>
        ))}
        {weeks.flat().map((d) => {
          const key = localDayKey(d);
          const inMonth = d.getMonth() === cursor.m;
          const st = states.get(key);
          const isToday = key === todayKey;
          return (
            <Link
              key={key}
              href={`/calendar?date=${key}`}
              role="gridcell"
              aria-label={`${d.toDateString()}${st === "pending" ? ", work pending" : st === "done" ? ", all done" : ""}`}
              className="flex h-8 items-center justify-center"
            >
              <span
                className={cn(
                  "tnum inline-flex size-[30px] items-center justify-center rounded-full text-[12.5px] transition-colors",
                  !inMonth && "text-faint/70",
                  st === "pending" && "bg-tint-red font-semibold text-danger",
                  st === "done" && "bg-tint-green font-semibold text-success",
                  !st && inMonth && "hover:bg-surface-2",
                  isToday && "ring-2 ring-accent ring-offset-1 ring-offset-surface",
                )}
              >
                {d.getDate()}
              </span>
            </Link>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-success" />All done</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-danger" />Pending</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full ring-2 ring-accent" />Today</span>
      </div>
    </div>
  );
}
