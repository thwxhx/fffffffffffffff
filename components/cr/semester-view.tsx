"use client";

import Link from "next/link";
import { ArrowRight, CircleCheck, History, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { useStudentData } from "@/components/student/student-data";
import { formatRelative } from "@/lib/deadlines";
import type { PromotionRecord } from "@/lib/types";
import { useCrData } from "./cr-data";

/**
 * Semester promotion for the CR's own class. In Stage 3 `promote_batch` runs as one
 * database transaction: it locks the class, checks nobody promoted it a moment ago,
 * creates the next semester, archives the current one and records the promotion.
 * No student rows are rewritten, so it can't leave anyone half-moved.
 */
export function SemesterView() {
  const { now } = useStudentData();
  const { term, roster, assignments, promotions, promote } = useCrData();
  const [confirming, setConfirming] = useState(false);
  const [done, setDone] = useState<PromotionRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const next = term.semester + 1;
  const nextName = term.namePattern.replace("{sem}", String(next));
  const isFinal = term.semester >= term.maxSemesters;
  const pendingWork = assignments.filter((a) => new Date(a.dueAt) >= now).length;

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Semester" description="Move your whole class to the next semester when it starts. Nobody has to change their class one by one." showOnMobile />

      {done && (
        <div role="status" className="mb-5 flex items-start gap-3 rounded-[var(--radius-card)] bg-tint-green px-4 py-3">
          <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
          <div className="text-[14px]">
            <p>
              {done.fromName} is now <span className="font-semibold">{done.toName}</span>. {done.studentCount} students moved.
            </p>
            <p className="mt-1 text-muted">
              Next: <Link href="/cr/subjects" className="font-medium text-accent-strong hover:underline">add this semester&apos;s subjects</Link>. {done.fromName}&apos;s work is under Previous semesters.
            </p>
          </div>
        </div>
      )}

      <section className="rounded-[var(--radius-card)] border border-line bg-surface">
        <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-[1fr_auto_1fr]">
          <div className="bg-surface p-5">
            <p className="text-[12.5px] text-muted">Current</p>
            <p className="mt-0.5 text-[22px] font-semibold">{term.className}</p>
            <p className="text-[13px] text-muted">Semester {term.semester} · {term.academicYear}</p>
          </div>
          <div className="hidden items-center bg-surface px-2 sm:flex">
            <ArrowRight className="size-5 text-faint" aria-hidden />
          </div>
          <div className="bg-surface p-5">
            <p className="text-[12.5px] text-muted">After promotion</p>
            {isFinal ? (
              <p className="mt-1 text-[14px] text-muted">Semester {term.semester} is the last one for this programme.</p>
            ) : (
              <>
                <p className="mt-0.5 text-[22px] font-semibold text-accent-strong">{nextName}</p>
                <p className="text-[13px] text-muted">Semester {next}</p>
              </>
            )}
          </div>
        </div>
        <div className="space-y-2 border-t border-line p-5 text-[13.5px]">
          <p><span className="tnum font-semibold">{roster.length}</span> students in {term.className} will move to {isFinal ? "—" : nextName}.</p>
          <ul className="list-inside list-disc space-y-1 text-muted">
            <li>{term.className}&apos;s assignments, completions, notes and notifications are kept as history.</li>
            <li>The new semester starts empty: add its subjects, then publish assignments.</li>
            <li>Other classes aren&apos;t affected.</li>
          </ul>
          {pendingWork > 0 && (
            <p className="text-warning">{pendingWork} assignment{pendingWork === 1 ? " still has" : "s still have"} an upcoming deadline in {term.className}. Promote only once the new semester has actually started.</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-4">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
            <ShieldCheck className="size-4" aria-hidden /> The admin can reverse an accidental promotion.
          </p>
          <Button className="ml-auto" disabled={isFinal} onClick={() => setConfirming(true)}>
            Promote class to next semester
          </Button>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <History className="size-4 text-muted" aria-hidden /> Promotion history
        </h2>
        {promotions.length === 0 ? (
          <p className="mt-2 text-[13.5px] text-muted">This class hasn&apos;t been promoted yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {promotions.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 py-2.5 text-[14px]">
                <span className="font-medium">{p.fromName} → {p.toName}</span>
                <span className="text-[12.5px] text-muted">{p.studentCount} students · by {p.by} · {formatRelative(p.at, now)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog
        open={confirming}
        title={`Promote ${term.className} to ${nextName}?`}
        body={`You're about to promote ${term.className} to ${nextName}. This will update the semester and class association for all ${roster.length} students currently belonging to ${term.className}.`}
        confirmLabel="Confirm promotion"
        busy={busy}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setBusy(true);
          setDone(promote());
          setConfirming(false);
          setBusy(false);
        }}
      />
    </div>
  );
}
