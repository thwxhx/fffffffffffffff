"use client";

import Link from "next/link";
import { ArrowLeft, ImageIcon, Search } from "lucide-react";
import { useState } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/deadlines";
import type { AdminBugReport, BugStatus } from "@/lib/types";
import { useAdminData } from "./admin-data";

const TONE: Record<BugStatus, Tone> = { pending: "amber", reviewing: "blue", resolved: "green", rejected: "neutral" };
const LABEL: Record<BugStatus, string> = { pending: "Pending", reviewing: "Reviewing", resolved: "Resolved", rejected: "Rejected" };
const fullFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export function BugsView() {
  const { now } = useStudentData();
  const { bugs } = useAdminData();
  const [status, setStatus] = useState<BugStatus | "open" | "all">("open");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const term = q.trim().toLowerCase();
  const list = bugs
    .filter((b) => (status === "all" ? true : status === "open" ? b.status === "pending" || b.status === "reviewing" : b.status === status))
    .filter((b) => !term || `${b.title} ${b.description} ${b.reporterName} ${b.reporterEmail}`.toLowerCase().includes(term))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const open = bugs.find((b) => b.id === openId) ?? null;

  return (
    <div className="mx-auto max-w-[1180px]">
      <PageHeader title="Bug reports" description="Reports from students. Status changes notify the reporter." showOnMobile />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className={cn("min-w-0", open && "max-lg:hidden")}>
          <div className="grid grid-cols-[minmax(0,1fr)_150px] gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reports" aria-label="Search bug reports"
                className="h-10 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none focus:border-accent focus:ring-3 focus:ring-accent/15" />
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status">
              <option value="open">Open</option>
              <option value="all">All</option>
              {(Object.keys(LABEL) as BugStatus[]).map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
            </Select>
          </div>
          <ul className="mt-4 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
            {list.length === 0 && <li className="px-5 py-12 text-center text-[14px] text-muted">No reports here.</li>}
            {list.map((b) => (
              <li key={b.id}>
                <button type="button" onClick={() => setOpenId(b.id)} aria-current={b.id === openId ? "true" : undefined}
                  className={cn("flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-2", b.id === openId && "bg-accent-wash")}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{b.title}</span>
                    <span className="block truncate text-[12.5px] text-muted">{b.reporterName} · {b.reporterClass} · {formatRelative(b.createdAt, now)}{b.attachmentName && " · 1 screenshot"}</span>
                  </span>
                  <Badge tone={TONE[b.status]}>{LABEL[b.status]}</Badge>
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className={cn("min-w-0", !open && "max-lg:hidden")}>
          {open ? <BugDetail key={open.id} b={open} onBack={() => setOpenId(null)} /> : (
            <p className="rounded-[var(--radius-card)] border border-dashed border-line-strong px-6 py-16 text-center text-[14px] text-muted">Select a report to read it.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function BugDetail({ b, onBack }: { b: AdminBugReport; onBack: () => void }) {
  const { updateBug } = useAdminData();
  const [status, setStatus] = useState<BugStatus>(b.status);
  const [note, setNote] = useState(b.adminNote ?? "");
  const [saved, setSaved] = useState(false);
  const dirty = status !== b.status || note !== (b.adminNote ?? "");
  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface p-5 lg:sticky lg:top-24">
      <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg lg:hidden">
        <ArrowLeft className="size-4" aria-hidden /> All reports
      </button>
      <h2 className="text-[17px] font-semibold">{b.title}</h2>
      <p className="mt-1 text-[12.5px] text-muted">{fullFmt.format(new Date(b.createdAt))}</p>
      <dl className="mt-4 space-y-1 text-[13.5px]">
        <div className="flex gap-2"><dt className="w-16 text-muted">From</dt><dd>{b.studentId ? <Link href={`/admin/students/${b.studentId}`} className="hover:text-accent-strong">{b.reporterName}</Link> : `${b.reporterName} (deleted account)`}</dd></div>
        <div className="flex gap-2"><dt className="w-16 text-muted">Email</dt><dd className="truncate">{b.reporterEmail}</dd></div>
        <div className="flex gap-2"><dt className="w-16 text-muted">Class</dt><dd>{b.reporterClass}</dd></div>
      </dl>
      <p className="mt-4 text-[14px] leading-relaxed whitespace-pre-wrap">{b.description}</p>
      {b.attachmentName && (
        // Stage 3: a short-lived signed URL from the private bug-attachments bucket.
        <div className="mt-4 flex items-center gap-3 rounded-[var(--radius-ctl)] border border-line px-3 py-2.5 text-[13px]">
          <ImageIcon className="size-4 text-muted" aria-hidden />
          <span className="flex-1 truncate">{b.attachmentName}</span>
          <span className="text-muted">Preview in Stage 3</span>
        </div>
      )}
      <form
        className="mt-5 space-y-3 border-t border-line pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          updateBug(b.id, status, note.trim());
          setSaved(true);
        }}
      >
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium">Status</span>
          <Select value={status} onChange={(e) => (setStatus(e.target.value as BugStatus), setSaved(false))}>
            {(Object.keys(LABEL) as BugStatus[]).map((s) => <option key={s} value={s}>{LABEL[s]}</option>)}
          </Select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-[13px] font-medium">Note to the student <span className="font-normal text-faint">(optional)</span></span>
          <Textarea rows={3} value={note} maxLength={1000} onChange={(e) => (setNote(e.target.value), setSaved(false))} />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={!dirty}>Save</Button>
          {saved && !dirty && <span className="text-[13px] text-success" role="status">Saved. The student will be notified.</span>}
        </div>
      </form>
    </section>
  );
}
