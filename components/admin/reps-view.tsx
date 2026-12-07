"use client";

import Link from "next/link";
import { Plus, Search, ShieldOff } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { PageHeader } from "@/components/ui/page-header";
import { Switch } from "@/components/ui/switch";
import { useStudentData } from "@/components/student/student-data";
import { formatRelative } from "@/lib/deadlines";
import { className } from "@/lib/class-name";
import type { AdminStudent, CrGrant } from "@/lib/types";
import { useAdminData } from "./admin-data";

/** All current class reps, grouped by class. Only the admin can grant or revoke. */
export function RepsView() {
  const { now } = useStudentData();
  const { batches, grants, studentById, revokeCr, grantCr, setIndividualAccess, avatars } = useAdminData();
  const [revoking, setRevoking] = useState<CrGrant | null>(null);
  const [granting, setGranting] = useState<AdminStudent | null>(null);

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader
        title="Class reps"
        description="CR access is per class and takes effect immediately. CRs can never grant access to anyone, including themselves."
        showOnMobile
      />
      <div className="space-y-6">
        {batches.map((b) => {
          const list = grants.filter((g) => g.batchId === b.id);
          return (
            <section key={b.id}>
              <div className="mb-2 flex items-baseline gap-2">
                <h2 className="text-[15px] font-semibold">{className(b)}</h2>
                <span className="text-[13px] text-muted">{b.department}</span>
              </div>
              <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
                {list.length === 0 && <li className="px-4 py-3 text-[13.5px] text-muted">No class rep yet.</li>}
                {list.map((g) => {
                  const s = studentById(g.userId);
                  const hasAvatar = avatars.some((a) => a.grantId === g.id);
                  return (
                    <li key={g.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <Link href={`/admin/students/${g.userId}`} className="text-[14px] font-medium hover:text-accent-strong">{s?.fullName ?? "Unknown"}</Link>
                        <p className="text-[12.5px] text-muted">
                          Roll {s?.rollNo ?? "—"} · since {formatRelative(g.grantedAt, now)} · {hasAvatar ? "avatar set" : <Link href="/admin/settings#avatars" className="hover:underline">no avatar</Link>}
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-[13px] text-muted">
                        <Switch checked={g.canViewIndividual} onChange={(v) => setIndividualAccess(g.id, v)} label={`Let ${s?.fullName} see each student's progress`} />
                        Individual progress
                      </label>
                      <Button size="sm" variant="secondary" onClick={() => setRevoking(g)}>
                        <ShieldOff className="size-3.5" aria-hidden /> Revoke
                      </Button>
                    </li>
                  );
                })}
                <li className="px-4 py-2.5">
                  <AddRep batchId={b.id} onPick={setGranting} />
                </li>
              </ul>
            </section>
          );
        })}
      </div>

      <ConfirmDialog
        open={!!revoking}
        tone="danger"
        title="Revoke CR access?"
        body={revoking && `${studentById(revoking.userId)?.fullName} will immediately lose CR tools for ${className(batches.find((b) => b.id === revoking.batchId)!)}.`}
        confirmLabel="Revoke access"
        onCancel={() => setRevoking(null)}
        onConfirm={() => (revoking && revokeCr(revoking.id), setRevoking(null))}
      />
      <ConfirmDialog
        open={!!granting}
        title={`Make ${granting?.fullName} a class rep?`}
        body={granting && `They'll be able to publish assignments, notes and notifications for ${className(batches.find((b) => b.id === granting.batchId)!)}.`}
        confirmLabel="Grant CR access"
        onCancel={() => setGranting(null)}
        onConfirm={() => (granting && grantCr(granting.id), setGranting(null))}
      />
    </div>
  );
}

function AddRep({ batchId, onPick }: { batchId: string; onPick: (s: AdminStudent) => void }) {
  const { students, grants } = useAdminData();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-8 items-center gap-1.5 text-[13px] font-medium text-accent-strong hover:underline">
        <Plus className="size-4" aria-hidden /> Add class rep
      </button>
    );
  const term = q.trim().toLowerCase();
  const options = students
    .filter((s) => s.batchId === batchId && s.status === "active" && s.role === "student" && !grants.some((g) => g.userId === s.id))
    .filter((s) => !term || s.fullName.toLowerCase().includes(term) || String(s.rollNo) === term)
    .slice(0, 6);
  return (
    <div className="py-1">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search this class by name or roll number"
          aria-label="Search students to make class rep"
          className="h-9 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none focus:border-accent focus:ring-3 focus:ring-accent/15"
        />
      </div>
      <ul className="mt-1">
        {options.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => (onPick(s), setOpen(false), setQ(""))} className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-[13.5px] hover:bg-surface-2">
              <span className="tnum w-7 text-muted">{s.rollNo}</span>
              <span className="flex-1">{s.fullName}</span>
              <span className="text-[12px] text-accent-strong">Grant</span>
            </button>
          </li>
        ))}
        {options.length === 0 && <li className="px-2 py-1.5 text-[13px] text-muted">No matching students.</li>}
      </ul>
      <button type="button" onClick={() => (setOpen(false), setQ(""))} className="mt-1 text-[12.5px] text-muted hover:text-fg">Cancel</button>
    </div>
  );
}
