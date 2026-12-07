"use client";

import { RotateCcw, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressBar } from "@/components/ui/progress-bar";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatDue } from "@/lib/deadlines";
import { className } from "@/lib/class-name";
import type { RosterStudent } from "@/lib/types";
import { progressOf } from "@/lib/progress";
import { useAdminData, type AdminAssignment } from "./admin-data";

/** Every assignment from every CR. Deleting hides it for everyone; it can be restored. */
export function AllAssignments() {
  const { now } = useStudentData();
  const { assignments, batches, students, subjectsByBatch, setAssignmentDeleted } = useAdminData();
  const [batchId, setBatchId] = useState("all");
  const [show, setShow] = useState<"live" | "deleted">("live");
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<AdminAssignment | null>(null);

  const rosterOf = (bid: string): RosterStudent[] =>
    students.filter((s) => s.batchId === bid && s.status === "active").map((s) => ({ id: s.id, fullName: s.fullName, rollNo: s.rollNo ?? 0, email: s.email }));
  const term = q.trim().toLowerCase();
  const list = assignments
    .filter((a) => (show === "live" ? !a.deletedAt : !!a.deletedAt))
    .filter((a) => batchId === "all" || a.batchId === batchId)
    .filter((a) => !term || `${a.title} ${a.createdBy}`.toLowerCase().includes(term))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="All assignments" description="Everything published by every class rep." showOnMobile />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_180px_150px]">
        <div className="relative col-span-2 sm:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or CR" aria-label="Search assignments"
            className="h-10 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none focus:border-accent focus:ring-3 focus:ring-accent/15" />
        </div>
        <Select value={batchId} onChange={(e) => setBatchId(e.target.value)} aria-label="Class">
          <option value="all">All classes</option>
          {batches.map((b) => <option key={b.id} value={b.id}>{className(b)}</option>)}
        </Select>
        <Select value={show} onChange={(e) => setShow(e.target.value as "live" | "deleted")} aria-label="Show">
          <option value="live">Live</option>
          <option value="deleted">Deleted</option>
        </Select>
      </div>

      <ul className="mt-4 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
        {list.length === 0 && <li className="px-5 py-12 text-center text-[14px] text-muted">{show === "deleted" ? "Nothing deleted." : "No assignments match."}</li>}
        {list.map((a) => {
          const p = progressOf(a, rosterOf(a.batchId), now);
          const subject = (subjectsByBatch[a.batchId] ?? []).find((s) => s.id === a.subjectId)?.name;
          return (
            <li key={a.id} className="grid grid-cols-1 gap-x-5 gap-y-2 px-4 py-3 sm:px-5 md:grid-cols-[minmax(0,1fr)_170px_auto] md:items-center">
              <div className="min-w-0">
                <p className={cn("truncate text-[14px] font-medium", a.deletedAt && "text-muted line-through")}>{a.title}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted">
                  <Badge tone="neutral">{className(batches.find((b) => b.id === a.batchId)!)}</Badge>
                  {subject && <span>{subject}</span>}
                  <span>· due {formatDue(a.dueAt, now)} · by {a.createdBy}</span>
                </p>
              </div>
              <div>
                <p className="tnum text-[12.5px]"><span className="font-semibold">{p.completed}</span><span className="text-muted">/{p.eligible.length} done</span></p>
                <ProgressBar value={p.completed} max={p.eligible.length} label={`${p.pct}% completed`} className="mt-1" />
              </div>
              <div className="flex justify-end">
                {a.deletedAt ? (
                  <Button size="sm" variant="secondary" onClick={() => setAssignmentDeleted(a.id, false)}>
                    <RotateCcw className="size-3.5" aria-hidden /> Restore
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setToDelete(a)} className="hover:text-danger">
                    <Trash2 className="size-3.5" aria-hidden /> Delete
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!toDelete}
        tone="danger"
        title="Delete this assignment?"
        body={toDelete && <>“{toDelete.title}” disappears for every student in {className(batches.find((b) => b.id === toDelete.batchId)!)}. You can restore it from Deleted.</>}
        confirmLabel="Delete"
        onCancel={() => setToDelete(null)}
        onConfirm={() => (toDelete && setAssignmentDeleted(toDelete.id, true), setToDelete(null))}
      />
    </div>
  );
}
