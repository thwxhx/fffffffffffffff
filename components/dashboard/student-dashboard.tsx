"use client";

import Link from "next/link";
import { CalendarDays, ClipboardCheck, Clock, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { useHydrated, useStudentData } from "@/components/student/student-data";
import { Panel } from "@/components/ui/panel";
import { PillTabs } from "@/components/ui/pill-tabs";
import { computeStats, deadlineState } from "@/lib/deadlines";
import { usePlatform } from "@/components/platform/platform-data";
import type { ActivityItem, ActivityKind, NotificationType } from "@/lib/types";
import { AssignmentList, sortForList } from "./assignment-list";
import { DashboardSkeleton } from "./skeleton";
import { MiniCalendar } from "./mini-calendar";
import { RecentActivity } from "./recent-activity";
import { StatTiles } from "./stat-tiles";
import { StatusPoster } from "./status-poster";
import { UpcomingList } from "./upcoming";

type Tab = "all" | "pending" | "completed" | "overdue" | "important";
const DASHBOARD_ROWS = 6;

const ACTIVITY_KIND: Partial<Record<NotificationType, ActivityKind>> = {
  reminder: "reminder",
  announcement: "announcement",
  assignment_new: "new_assignment",
  deadline_changed: "deadline",
  due_tomorrow: "deadline",
};

/**
 * Deadlines are shown in the student's own timezone and locale, which the server
 * doesn't know, so the dashboard renders in the browser (skeleton first).
 */
export function StudentDashboard() {
  return useHydrated() ? <Dashboard /> : <DashboardSkeleton />;
}

function Dashboard() {
  const { now, viewer, items, toggle, notifications } = useStudentData();
  // Meme levels and the auto-reveal rule come from Admin → Settings.
  const { memeLevels, memeSettings } = usePlatform();
  const [tab, setTab] = useState<Tab>("all");
  const completion = { toggle };

  const stats = computeStats(items, now);

  const filtered = useMemo(() => {
    const f = items.filter((a) => {
      if (tab === "pending") return a.status === "pending";
      if (tab === "completed") return a.status === "completed";
      if (tab === "overdue") return deadlineState(a, now) === "overdue";
      if (tab === "important") return a.priority !== "normal";
      return true;
    });
    return sortForList(f);
  }, [items, tab, now]);

  // Own completions in the last 7 days + notification activity, newest first.
  const recent = useMemo(() => {
    const weekAgo = now.getTime() - 7 * 86_400_000;
    const mine: ActivityItem[] = items
      .filter((a) => a.completedAt && new Date(a.completedAt).getTime() >= weekAgo)
      .map((a) => ({ id: `c-${a.id}`, kind: "completed", text: `You completed ${a.title}`, at: a.completedAt! }));
    const fromNotifications: ActivityItem[] = notifications.map((n) => ({
      id: n.id,
      kind: ACTIVITY_KIND[n.type] ?? "announcement",
      text: n.title,
      at: n.createdAt,
    }));
    return [...mine, ...fromNotifications].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
  }, [items, notifications, now]);

  const firstName = viewer.fullName.split(/\s+/)[0];
  const subtitle =
    stats.overdue > 0
      ? `${stats.overdue} overdue. Let's clear ${stats.overdue === 1 ? "it" : "them"} first.`
      : stats.dueIn48h > 0
        ? `${stats.dueIn48h} due in the next 48 hours.`
        : stats.pending > 0
          ? "Nothing urgent. Good time to get ahead."
          : "You're all caught up.";

  const tabs = [
    { value: "all" as const, label: "All", count: items.length },
    { value: "pending" as const, label: "Pending", count: stats.pending },
    { value: "completed" as const, label: "Completed", count: stats.completed },
    { value: "overdue" as const, label: "Overdue", count: stats.overdue },
    { value: "important" as const, label: "Important", count: items.filter((a) => a.priority !== "normal").length },
  ];

  return (
    <div className="mx-auto max-w-[1360px]">
      {/* Below xl the two columns dissolve (display: contents) and `order` sets the phone/tablet
          sequence: greeting, tiles, deadlines, assignments, status, calendar, progress. */}
      <div className="flex flex-col gap-5 lg:gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* Main column */}
        <div className="contents xl:block xl:min-w-0 xl:space-y-6">
          <header className="order-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
            <div>
              <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.02em] sm:text-[28px]">
                Welcome back, {firstName}
              </h1>
              <p className="mt-1 text-[15px] text-muted">{subtitle}</p>
            </div>
            <p className="text-[13px] text-muted">
              {viewer.className}
              {viewer.rollNo !== null && <> · Roll {viewer.rollNo}</>}
            </p>
          </header>

          <div className="order-2">
            <StatTiles s={stats} />
          </div>

          <Panel icon={<ClipboardCheck />} title="Your assignments" href="/tasks" className="order-4" bodyClassName="pt-1">
            <PillTabs tabs={tabs} value={tab} onChange={setTab} label="Filter assignments" />
            <div className="mt-3">
              <AssignmentList
                items={filtered.slice(0, DASHBOARD_ROWS)}
                now={now}
                onToggle={completion.toggle}
                empty={
                  tab === "completed" ? "Nothing completed yet." :
                  tab === "overdue" ? "No overdue work. Nice." :
                  "No assignments here."
                }
              />
            </div>
            {filtered.length > DASHBOARD_ROWS && (
              <p className="pt-3 text-[13px] text-muted">
                Showing {DASHBOARD_ROWS} of {filtered.length}.{" "}
                <Link href="/tasks" className="font-medium text-accent-strong hover:underline">See all</Link>
              </p>
            )}
          </Panel>

          <div className="order-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:gap-6">
            <Panel icon={<CalendarDays />} title="Academic calendar" href="/calendar">
              <MiniCalendar items={items} now={now} />
            </Panel>
            <Panel icon={<Zap />} title="Recent activity" href="/notifications" bodyClassName="pt-0">
              <RecentActivity items={recent} now={now} />
            </Panel>
          </div>
        </div>

        {/* Right rail */}
        <aside className="contents xl:block xl:min-w-0 xl:space-y-6 xl:pt-[76px]">
          <div className="order-5">
            <StatusPoster items={items} now={now} levels={memeLevels} settings={memeSettings} />
          </div>
          <Panel icon={<Clock />} title="Upcoming deadlines" href="/calendar" className="order-3" bodyClassName="pt-0">
            <UpcomingList items={items} now={now} />
          </Panel>
          <div className="order-7 rounded-[var(--radius-card)] border border-line px-5 py-4">
            <div className="flex items-baseline justify-between">
              <p className="text-[14px] font-medium">Semester progress</p>
              <p className="tnum text-[14px] font-semibold text-accent-strong">
                {stats.total ? Math.round((stats.completed / stats.total) * 100) : 0}%
              </p>
            </div>
            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.total ? Math.round((stats.completed / stats.total) * 100) : 0} aria-label="Assignments completed this semester">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-500"
                style={{ width: `${stats.total ? (stats.completed / stats.total) * 100 : 0}%` }}
              />
            </div>
            <p className="tnum mt-2 text-[12.5px] text-muted">
              {stats.completed} of {stats.total} assignments done in {viewer.className}
            </p>
          </div>
        </aside>
      </div>

    </div>
  );
}
