"use client";

import Link from "next/link";
import { BellRing, Lock, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { PillTabs } from "@/components/ui/pill-tabs";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatDue } from "@/lib/deadlines";
import { eligibleFor, progressOf } from "@/lib/progress";
import { useCrData } from "./cr-data";

export function ClassProgress() {
  const { now } = useStudentData();
  const { assignments, roster, subjects, canViewIndividual, term } = useCrData();
  const [view, setView] = useState<"assignments" | "students">("assignments");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"low" | "roll">("low");

  const byAssignment = useMemo(
    () => assignments.map((a) => ({ a, p: progressOf(a, roster, now) })).sort((x, y) => x.a.dueAt.localeCompare(y.a.dueAt)),
    [assignments, roster, now],
  );

  // Per student: only assignments they were given count towards their numbers.
  const byStudent = useMemo(() => {
    const rows = roster.map((s) => {
      let total = 0, done = 0, missed = 0;
      for (const a of assignments) {
        if (!eligibleFor(a, [s]).length) continue;
        total++;
        if (a.completions[s.id]) done++;
        else if (new Date(a.dueAt) < now) missed++;
      }
      return { s, total, done, missed, pct: total ? Math.round((done / total) * 100) : 0 };
    });
    return rows;
  }, [roster, assignments, now]);

  const studentRows = byStudent
    .filter(({ s }) => !q.trim() || s.fullName.toLowerCase().includes(q.trim().toLowerCase()) || String(s.rollNo) === q.trim())
    .sort((x, y) => (sort === "roll" ? x.s.rollNo - y.s.rollNo : x.pct - y.pct || y.missed - x.missed));

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? "";

  return (
    <div className="mx-auto max-w-[1040px]">
      <PageHeader title="Class progress" description={`${term.className} · ${roster.length} students · ${assignments.length} assignments this semester`} />
      <PillTabs
        label="View"
        value={view}
        onChange={setView}
        tabs={[
          { value: "assignments", label: "By assignment" },
          { value: "students", label: "By student" },
        ]}
      />

      {view === "assignments" ? (
        <div className="mt-4 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
          {byAssignment.length === 0 && <p className="px-5 py-12 text-center text-[14px] text-muted">No assignments yet.</p>}
          <ul className="divide-y divide-line">
            {byAssignment.map(({ a, p }) => {
              const past = new Date(a.dueAt) < now;
              return (
                <li key={a.id}>
                  <Link href={`/cr/assignments/${a.id}`} className="group grid grid-cols-1 gap-x-6 gap-y-2 px-4 py-3 hover:bg-surface-2 sm:px-5 md:grid-cols-[minmax(0,1fr)_260px]">
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-medium group-hover:text-accent-strong">{a.title}</span>
                      <span className="text-[12.5px] text-muted">
                        {subjectName(a.subjectId)} · {formatDue(a.dueAt, now)} · {a.audience === "class" ? "Class" : `${p.eligible.length} selected`}
                      </span>
                    </span>
                    <span className="self-center">
                      <span className="flex justify-between text-[12.5px]">
                        <span className="tnum"><span className="font-semibold">{p.completed}</span><span className="text-muted">/{p.eligible.length} done</span></span>
                        <span className={cn("tnum", past && p.missed ? "text-danger" : "text-muted")}>{past ? `${p.missed} missed` : `${p.pending} pending`}</span>
                      </span>
                      <ProgressBar value={p.completed} max={p.eligible.length} label={`${p.pct}% completed`} className="mt-1" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : !canViewIndividual ? (
        <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-card)] border border-line px-4 py-3 text-[13.5px] text-muted">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
          Seeing each student&apos;s progress needs permission from the admin. Class totals are under “By assignment”.
        </p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name or roll number"
                aria-label="Search students"
                className="h-9 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none placeholder:text-faint focus:border-accent focus:ring-3 focus:ring-accent/15"
              />
            </div>
            <label className="ml-auto inline-flex items-center gap-2 text-[13px] text-muted">
              Sort
              <select value={sort} onChange={(e) => setSort(e.target.value as "low" | "roll")} className="h-9 rounded-[var(--radius-ctl)] border border-line-strong bg-input px-2 text-[13px] text-fg">
                <option value="low">Least completed first</option>
                <option value="roll">Roll number</option>
              </select>
            </label>
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Only you and the admin can see this. Students never see each other&apos;s progress.</p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {studentRows.map(({ s, total, done, missed, pct }) => (
              <li key={s.id} className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:grid-cols-[32px_minmax(0,1fr)_200px_90px_40px]">
                <span className="tnum col-start-1 row-start-1 text-[13px] text-muted">{s.rollNo}</span>
                <span className="col-start-2 row-start-1 truncate text-[14px]">{s.fullName}</span>
                <span className="col-span-2 col-start-2 row-start-2 sm:col-span-1 sm:col-start-3 sm:row-start-1">
                  <span className="tnum block text-[12px] text-muted">{done}/{total} done · {pct}%</span>
                  <ProgressBar value={done} max={total} label={`${pct}%`} className="mt-1" />
                </span>
                <span className={cn("tnum col-start-3 row-start-1 text-right text-[12.5px] sm:col-start-4", missed ? "text-danger" : "text-muted")}>{missed ? `${missed} missed` : "—"}</span>
                <Link href={`/cr/notify?student=${s.id}`} aria-label={`Send ${s.fullName} a reminder`} title="Send a reminder" className="hidden size-8 items-center justify-center justify-self-end rounded-md text-muted hover:bg-surface-2 hover:text-fg sm:col-start-5 sm:row-start-1 sm:inline-flex">
                  <BellRing className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
