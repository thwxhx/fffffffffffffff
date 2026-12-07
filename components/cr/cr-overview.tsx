"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, FilePlus2, Megaphone } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useStudentData } from "@/components/student/student-data";
import { formatDue, formatRelative } from "@/lib/deadlines";
import { progressOf } from "@/lib/progress";
import { useCrData } from "./cr-data";

export function CrOverview() {
  const { now } = useStudentData();
  const { assignments, roster, sent, term } = useCrData();
  const withP = assignments.map((a) => ({ a, p: progressOf(a, roster, now) }));
  const upcoming = withP.filter(({ a }) => new Date(a.dueAt) >= now).sort((x, y) => x.a.dueAt.localeCompare(y.a.dueAt));
  const missed = withP.filter(({ p }) => p.missed > 0).sort((x, y) => y.p.missed - x.p.missed);
  const avg = upcoming.length ? Math.round(upcoming.reduce((n, { p }) => n + p.pct, 0) / upcoming.length) : 0;

  const stats = [
    { label: "Students", value: roster.length },
    { label: "Upcoming assignments", value: upcoming.length },
    { label: "Avg. completion (upcoming)", value: `${avg}%` },
    { label: "Missed deadlines", value: missed.reduce((n, { p }) => n + p.missed, 0), danger: true },
  ];

  return (
    <div className="mx-auto max-w-[1200px]">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[13px] font-medium text-accent-strong">Class rep</p>
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">{term.className}</h1>
          <p className="mt-0.5 text-[14px] text-muted">
            {term.batchLabel} · Semester {term.semester} · {term.academicYear}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Link href="/cr/notify" className={buttonClass("secondary")}>
            <Megaphone className="size-4" aria-hidden /> <span className="sm:hidden">Notify</span><span className="max-sm:hidden">Send notification</span>
          </Link>
          <Link href="/cr/assignments/new" className={buttonClass("primary")}>
            <FilePlus2 className="size-4" aria-hidden /> <span className="sm:hidden">New assignment</span><span className="max-sm:hidden">Create assignment</span>
          </Link>
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-surface px-5 py-4">
            <dt className="text-[13px] text-muted">{s.label}</dt>
            <dd className={`tnum mt-1 text-[26px] leading-none font-semibold tracking-[-0.02em] ${s.danger && s.value ? "text-danger" : ""}`}>{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel icon={<CalendarClock />} title="Upcoming deadlines" href="/cr/assignments" bodyClassName="pt-0">
          {upcoming.length === 0 ? (
            <p className="py-8 text-center text-[13.5px] text-muted">Nothing upcoming. <Link href="/cr/assignments/new" className="font-medium text-accent-strong hover:underline">Create an assignment</Link></p>
          ) : (
            <ul className="divide-y divide-line">
              {upcoming.slice(0, 6).map(({ a, p }) => (
                <li key={a.id}>
                  <Link href={`/cr/assignments/${a.id}`} className="group grid grid-cols-[minmax(0,1fr)_140px] items-center gap-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium group-hover:text-accent-strong">{a.title}</span>
                      <span className="text-[12.5px] text-muted">{formatDue(a.dueAt, now)} · {a.audience === "class" ? "Class" : `${p.eligible.length} selected`}</span>
                    </span>
                    <span>
                      <span className="tnum block text-right text-[12.5px]"><span className="font-semibold">{p.completed}</span><span className="text-muted">/{p.eligible.length}</span></span>
                      <ProgressBar value={p.completed} max={p.eligible.length} label={`${p.completed} of ${p.eligible.length} completed`} className="mt-1" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="space-y-6">
          <Panel icon={<AlertTriangle />} title="Missed deadlines" bodyClassName="pt-0">
            {missed.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-muted">Everyone met their deadlines.</p>
            ) : (
              <ul className="divide-y divide-line">
                {missed.slice(0, 4).map(({ a, p }) => (
                  <li key={a.id} className="flex items-center gap-3 py-2.5">
                    <Link href={`/cr/assignments/${a.id}`} className="min-w-0 flex-1 truncate text-[14px] hover:text-accent-strong">{a.title}</Link>
                    <span className="tnum shrink-0 text-[13px] font-medium text-danger">{p.missed} missed</span>
                    <Link href={`/cr/notify?assignment=${a.id}`} className="shrink-0 text-[12.5px] font-medium text-accent-strong hover:underline">Remind</Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel icon={<Megaphone />} title="Recently sent" href="/cr/notify" bodyClassName="pt-0">
            {sent.length === 0 ? (
              <p className="py-6 text-center text-[13.5px] text-muted">No notifications sent yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {sent.slice(0, 3).map((n) => (
                  <li key={n.id} className="py-2.5">
                    <p className="truncate text-[14px]">{n.title}</p>
                    <p className="text-[12.5px] text-muted">{n.audienceLabel} · {formatRelative(n.createdAt, now)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Link href="/cr/progress" className="flex items-center justify-between rounded-[var(--radius-card)] border border-line px-5 py-3.5 text-[14px] font-medium hover:bg-surface-2">
            Full class progress
            <ArrowRight className="size-4 text-muted" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
