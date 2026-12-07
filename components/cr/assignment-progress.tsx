"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BellRing, CircleCheck, Lock, Pencil, Trash2, X } from "lucide-react";
import { useState } from "react";
import { PriorityBadge } from "@/components/dashboard/assignment-list";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { PillTabs } from "@/components/ui/pill-tabs";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/deadlines";
import { progressOf } from "@/lib/progress";
import { CATEGORY_LABEL } from "@/lib/types";
import { AudienceBadge } from "./manage-assignments";
import { useCrData } from "./cr-data";

const fullFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function AssignmentProgressView({ id, notice }: { id: string; notice?: "published" | "updated" }) {
  const router = useRouter();
  const { now } = useStudentData();
  const { assignments, roster, subjects, canViewIndividual, deleteAssignment } = useCrData();
  const [tab, setTab] = useState<"all" | "done" | "pending">("pending");
  const [showNotice, setShowNotice] = useState(!!notice);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const a = assignments.find((x) => x.id === id);

  if (!a)
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-[18px] font-semibold">Assignment not found</h1>
        <p className="mt-1.5 text-[14px] text-muted">It may have been deleted.</p>
        <Link href="/cr/assignments" className={buttonClass("secondary", "md", "mt-5")}>Back to assignments</Link>
      </div>
    );

  const p = progressOf(a, roster, now);
  const past = new Date(a.dueAt) < now;
  const subject = subjects.find((s) => s.id === a.subjectId);
  const rows = p.eligible
    .map((s) => ({ s, at: a.completions[s.id] ?? null }))
    .filter((r) => (tab === "all" ? true : tab === "done" ? !!r.at : !r.at));
  const pendingIds = p.eligible.filter((s) => !a.completions[s.id]).map((s) => s.id);

  const stats = [
    { label: "Completed", value: p.completed, cls: "text-success" },
    { label: past ? "Missed" : "Pending", value: past ? p.missed : p.pending, cls: past && p.missed ? "text-danger" : "" },
    { label: "Completed late", value: p.late, cls: "" },
    { label: "Recipients", value: p.eligible.length, cls: "" },
  ];

  return (
    <div className="mx-auto max-w-[960px]">
      <Link href="/cr/assignments" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Manage assignments
      </Link>

      {showNotice && (
        <div role="status" className="mb-4 flex items-start gap-3 rounded-[var(--radius-card)] bg-tint-green px-4 py-3">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <p className="flex-1 text-[14px]">
            {notice === "published" ? `Published to ${p.eligible.length} students. It's on their dashboards now.` : "Changes saved. Recipients see the update straight away."}
          </p>
          <button type="button" aria-label="Dismiss" onClick={() => setShowNotice(false)} className="text-muted hover:text-fg">
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-1.5">
            <AudienceBadge a={a} />
            <Badge tone="neutral">{CATEGORY_LABEL[a.category]}</Badge>
            {a.priority !== "normal" && <PriorityBadge p={a.priority} />}
          </div>
          <h1 className="mt-2.5 text-[22px] leading-snug font-semibold tracking-[-0.02em]">{a.title}</h1>
          <p className="mt-1 text-[13.5px] text-muted">
            {subject?.name} · due <span className={cn(past && "text-danger")}>{fullFmt.format(new Date(a.dueAt))}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/cr/assignments/${a.id}/edit`} className={buttonClass("secondary", "sm")}>
            <Pencil className="size-3.5" aria-hidden /> Edit
          </Link>
          <Button variant="secondary" size="sm" onClick={() => setConfirmDelete(true)} className="hover:text-danger">
            <Trash2 className="size-3.5" aria-hidden /> Delete
          </Button>
        </div>
      </div>

      <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="bg-surface px-4 py-3">
            <dt className="text-[12.5px] text-muted">{s.label}</dt>
            <dd className={cn("tnum mt-0.5 text-[22px] font-semibold", s.cls)}>{s.value}</dd>
          </div>
        ))}
      </dl>
      <ProgressBar value={p.completed} max={p.eligible.length} label={`${p.pct}% completed`} className="mt-3 h-2" />
      <p className="tnum mt-1.5 text-[12.5px] text-muted">{p.pct}% of recipients have completed it</p>

      <section className="mt-8">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-[15px] font-semibold">Students</h2>
          {pendingIds.length > 0 && (
            <Link
              href={`/cr/notify?assignment=${a.id}`}
              className={buttonClass("secondary", "sm", "ml-auto")}
            >
              <BellRing className="size-3.5" aria-hidden /> Remind {pendingIds.length} pending
            </Link>
          )}
        </div>

        {!canViewIndividual ? (
          <p className="mt-3 flex items-start gap-2 rounded-[var(--radius-card)] border border-line px-4 py-3 text-[13.5px] text-muted">
            <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
            You can see class totals. Seeing each student&apos;s status needs permission from the admin.
          </p>
        ) : (
          <>
            <div className="mt-3">
              <PillTabs
                label="Filter students"
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: "pending", label: past ? "Missed" : "Pending", count: p.pending },
                  { value: "done", label: "Completed", count: p.completed },
                  { value: "all", label: "All", count: p.eligible.length },
                ]}
              />
            </div>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {rows.length === 0 && <li className="py-8 text-center text-[13.5px] text-muted">Nobody here.</li>}
              {rows.map(({ s, at }) => {
                const late = at && new Date(at) > new Date(a.dueAt);
                return (
                  <li key={s.id} className="flex items-center gap-3 py-2.5 text-[14px]">
                    <span className="tnum w-8 text-[13px] text-muted">{s.rollNo}</span>
                    <span className="min-w-0 flex-1 truncate">{s.fullName}</span>
                    {at ? (
                      <span className="text-right text-[12.5px] text-muted">
                        <Badge tone={late ? "amber" : "green"}>{late ? "Late" : "Done"}</Badge>
                        <span className="ml-2 max-sm:hidden">{formatRelative(at, now)}</span>
                      </span>
                    ) : (
                      <Badge tone={past ? "red" : "neutral"}>{past ? "Missed" : "Pending"}</Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>

      <ConfirmDialog
        open={confirmDelete}
        tone="danger"
        title="Delete this assignment?"
        body={`It will disappear for all ${p.eligible.length} recipients. The admin keeps a record and can restore it.`}
        confirmLabel="Delete assignment"
        onConfirm={() => {
          deleteAssignment(a.id);
          router.push("/cr/assignments");
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
