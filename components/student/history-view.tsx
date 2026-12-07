"use client";

import { ChevronDown, ExternalLink, FileText, History } from "lucide-react";
import { useState } from "react";
import { PriorityBadge } from "@/components/dashboard/assignment-list";
import { Badge } from "@/components/ui/badge";
import { PageHeader, PageSkeleton } from "@/components/ui/page-header";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/cn";
import { CATEGORY_LABEL } from "@/lib/types";
import { isDriveUrl } from "@/lib/url";
import { useHydrated, useStudentData, type PastTerm } from "./student-data";

const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Earlier semesters, read-only: assignments with the student's own completion, and notes. */
export function HistoryView() {
  return useHydrated() ? <HistoryList /> : <PageSkeleton rows={3} />;
}

function HistoryList() {
  const { pastTerms, viewer } = useStudentData();
  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader title="Previous semesters" description="Assignments, your own progress and notes from earlier semesters, kept read-only." />
      {pastTerms.length === 0 ? (
        <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-dashed border-line-strong px-6 py-14 text-center">
          <History className="size-8 text-faint" aria-hidden />
          <p className="mt-3 text-[15px] font-medium">{viewer.className} is your first semester here</p>
          <p className="mt-1 max-w-sm text-[13.5px] text-muted">
            When your class moves to the next semester, everything from {viewer.className} will be kept here, including what you completed.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {pastTerms.map((t, i) => (
            <TermCard key={t.name + t.archivedAt} term={t} defaultOpen={i === 0} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TermCard({ term, defaultOpen }: { term: PastTerm; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<"work" | "notes">("work");
  const done = term.items.filter((a) => a.status === "completed").length;
  const total = term.items.length;
  const noteCount = Object.values(term.notes.bySubject).flat().reduce((n, m) => n + m.notes.length, 0) + term.notes.extra.reduce((n, m) => n + m.notes.length, 0);

  return (
    <li className="rounded-[var(--radius-card)] border border-line bg-surface">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-4 px-4 py-3.5 text-left sm:px-5">
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold">{term.name}</span>
          <span className="block text-[12.5px] text-muted">Ended {dateFmt.format(new Date(term.archivedAt))} · {total} assignments · {noteCount} notes</span>
        </span>
        <span className="hidden w-40 sm:block">
          <span className="tnum block text-right text-[12.5px] text-muted">{done}/{total} done</span>
          <ProgressBar value={done} max={total} label={`${done} of ${total} completed`} className="mt-1" />
        </span>
        <ChevronDown className={cn("size-5 text-muted transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="border-t border-line px-4 pt-3 pb-4 sm:px-5">
          <div className="mb-3 flex gap-1.5" role="tablist">
            {(["work", "notes"] as const).map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cn("h-8 rounded-full border px-3.5 text-[13px] font-medium", tab === k ? "border-accent bg-accent text-accent-fg" : "border-line hover:bg-surface-2")}>
                {k === "work" ? "Assignments" : "Notes"}
              </button>
            ))}
          </div>
          {tab === "work" ? (
            <ul className="divide-y divide-line">
              {total === 0 && <li className="py-4 text-[13.5px] text-muted">No assignments that semester.</li>}
              {[...term.items].sort((a, b) => a.dueAt.localeCompare(b.dueAt)).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px]">{a.title}</span>
                    <span className="text-[12.5px] text-muted">{a.subject.name} · {CATEGORY_LABEL[a.category]} · due {dateFmt.format(new Date(a.dueAt))}</span>
                  </span>
                  {a.priority !== "normal" && <PriorityBadge p={a.priority} />}
                  <Badge tone={a.status === "completed" ? "green" : "red"}>{a.status === "completed" ? "Completed" : "Not completed"}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="divide-y divide-line">
              {noteCount === 0 && <li className="py-4 text-[13.5px] text-muted">No notes were shared that semester.</li>}
              {[...term.subjects.map((s) => ({ label: s.name, mods: term.notes.bySubject[s.id] ?? [] })), { label: "Extra notes", mods: term.notes.extra }]
                .flatMap(({ label, mods }) => mods.flatMap((m) => m.notes.map((n) => ({ n, where: `${label} · ${m.name}` }))))
                .map(({ n, where }) => (
                  <li key={n.id}>
                    {isDriveUrl(n.driveUrl) ? (
                      <a href={n.driveUrl} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 py-2.5">
                        <FileText className="size-4 shrink-0 text-accent-strong" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] group-hover:text-accent-strong">{n.title}</span>
                          <span className="text-[12.5px] text-muted">{where}</span>
                        </span>
                        <ExternalLink className="size-3.5 text-faint" aria-hidden />
                      </a>
                    ) : (
                      <span className="flex items-center gap-3 py-2.5 text-[14px] text-muted">{n.title} (link unavailable)</span>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}
