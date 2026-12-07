"use client";

import Link from "next/link";
import { FilePlus2, Pencil, Search, Trash2, Users, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { PriorityBadge } from "@/components/dashboard/assignment-list";
import { Badge } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { PillTabs } from "@/components/ui/pill-tabs";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatDue } from "@/lib/deadlines";
import { progressOf } from "@/lib/progress";
import type { CrAssignment } from "@/lib/types";
import { useCrData } from "./cr-data";

type Tab = "active" | "past" | "all";

export function AudienceBadge({ a }: { a: CrAssignment }) {
  return a.audience === "class" ? (
    <Badge tone="neutral" icon={<Users className="size-3.5" />}>Class</Badge>
  ) : (
    <Badge tone="blue" icon={<UserCheck className="size-3.5" />}>{a.recipientIds.length} selected</Badge>
  );
}

export function ManageAssignments() {
  const { now } = useStudentData();
  const { assignments, roster, subjects, deleteAssignment, term } = useCrData();
  const [tab, setTab] = useState<Tab>("active");
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<CrAssignment | null>(null);

  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? "—";
  const isPast = (a: CrAssignment) => new Date(a.dueAt) < now;
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return assignments
      .filter((a) => (tab === "all" ? true : tab === "past" ? isPast(a) : !isPast(a)))
      .filter((a) => !term || `${a.title} ${subjectName(a.subjectId)}`.toLowerCase().includes(term))
      .sort((a, b) => (tab === "past" ? b.dueAt.localeCompare(a.dueAt) : a.dueAt.localeCompare(b.dueAt)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments, tab, q, now, subjects]);

  const delProgress = toDelete ? progressOf(toDelete, roster, now) : null;

  return (
    <div className="mx-auto max-w-[1120px]">
      <PageHeader
        title="Manage assignments"
        description={`${assignments.length} in ${term.className} this semester`}
        actions={
          <Link href="/cr/assignments/new" className={buttonClass("primary")}>
            <FilePlus2 className="size-4" aria-hidden /> Create assignment
          </Link>
        }
        showOnMobile
      />

      <div className="flex flex-wrap items-center gap-3">
        <PillTabs
          label="Show"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "active", label: "Upcoming", count: assignments.filter((a) => !isPast(a)).length },
            { value: "past", label: "Past deadline", count: assignments.filter(isPast).length },
            { value: "all", label: "All", count: assignments.length },
          ]}
        />
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search assignments"
            className="h-9 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none placeholder:text-faint focus:border-accent focus:ring-3 focus:ring-accent/15"
          />
        </div>
      </div>

      <div className="mt-4 rounded-[var(--radius-card)] border border-line bg-surface">
        <div className="hidden grid-cols-[minmax(0,1fr)_110px_120px_170px_76px] gap-4 border-b border-line px-5 py-2.5 text-[13px] font-medium text-muted md:grid">
          <span>Assignment</span>
          <span>For</span>
          <span>Deadline</span>
          <span>Completed</span>
          <span className="sr-only">Actions</span>
        </div>
        {list.length === 0 ? (
          <p className="px-5 py-12 text-center text-[14px] text-muted">
            {assignments.length === 0 ? "Nothing published yet." : "No assignments here."}{" "}
            <Link href="/cr/assignments/new" className="font-medium text-accent-strong hover:underline">Create one</Link>
          </p>
        ) : (
          <ul>
            {list.map((a) => {
              const p = progressOf(a, roster, now);
              return (
                <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-line px-4 py-3 last:border-b-0 sm:px-5 md:grid-cols-[minmax(0,1fr)_110px_120px_170px_76px]">
                  <Link href={`/cr/assignments/${a.id}`} className="group min-w-0">
                    <span className="block truncate text-[14px] font-medium group-hover:text-accent-strong">{a.title}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
                      {subjectName(a.subjectId)}
                      {a.priority !== "normal" && <PriorityBadge p={a.priority} />}
                      <span className="md:hidden">· {formatDue(a.dueAt, now)}</span>
                    </span>
                  </Link>
                  <span className="hidden md:block"><AudienceBadge a={a} /></span>
                  <span className={cn("tnum hidden text-[13.5px] md:block", isPast(a) ? "text-muted" : "text-fg/85")}>{formatDue(a.dueAt, now)}</span>
                  <div className="col-span-2 md:col-span-1">
                    <div className="flex items-baseline justify-between text-[12.5px]">
                      <span className="tnum"><span className="font-semibold">{p.completed}</span><span className="text-muted">/{p.eligible.length}</span></span>
                      {p.missed > 0 ? <span className="text-danger">{p.missed} missed</span> : <span className="text-muted">{p.pct}%</span>}
                    </div>
                    <ProgressBar value={p.completed} max={p.eligible.length} label={`${p.completed} of ${p.eligible.length} completed`} className="mt-1" />
                  </div>
                  <div className="col-start-2 row-start-1 flex justify-end gap-0.5 md:col-start-auto md:row-start-auto">
                    <Link href={`/cr/assignments/${a.id}/edit`} aria-label={`Edit ${a.title}`} title="Edit" className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
                      <Pencil className="size-4" />
                    </Link>
                    <button type="button" onClick={() => setToDelete(a)} aria-label={`Delete ${a.title}`} title="Delete" className="inline-flex size-9 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={!!toDelete}
        tone="danger"
        title="Delete this assignment?"
        body={
          toDelete && (
            <>
              <span className="font-medium text-fg">{toDelete.title}</span> will disappear for all {delProgress?.eligible.length} recipients
              {delProgress && delProgress.completed > 0 ? `, including the ${delProgress.completed} who completed it` : ""}. The admin keeps a record and can restore it.
            </>
          )
        }
        confirmLabel="Delete assignment"
        onConfirm={() => {
          if (toDelete) deleteAssignment(toDelete.id);
          setToDelete(null);
        }}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
}
