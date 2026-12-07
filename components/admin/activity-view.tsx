"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useStudentData } from "@/components/student/student-data";
import { formatRelative } from "@/lib/deadlines";
import { useAdminData } from "./admin-data";

const GROUPS: Record<string, string> = {
  all: "All actions",
  cr: "CR access",
  class: "Classes & moves",
  account: "Accounts",
  assignment: "Assignments",
  notification: "Notifications",
  bug: "Bug reports",
  settings: "Settings",
};
const fullFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Append-only. Written by the database alongside each action; nobody can edit or delete entries. */
export function ActivityView() {
  const { now } = useStudentData();
  const { logs } = useAdminData();
  const [group, setGroup] = useState("all");
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const list = logs
    .filter((l) => group === "all" || l.action.startsWith(group + ".") || (group === "settings" && (l.action.startsWith("meme.") || l.action.startsWith("avatar."))))
    .filter((l) => !term || `${l.actor} ${l.summary}`.toLowerCase().includes(term));
  return (
    <div className="mx-auto max-w-[960px]">
      <PageHeader title="Activity log" description="Important actions by admins, class reps and students. Entries can't be edited or deleted." showOnMobile />
      <div className="grid grid-cols-[minmax(0,1fr)_170px] gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by person or action" aria-label="Search activity"
            className="h-10 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none focus:border-accent focus:ring-3 focus:ring-accent/15" />
        </div>
        <Select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Type">
          {Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
      </div>
      <ol className="mt-4 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
        {list.length === 0 && <li className="px-5 py-12 text-center text-[14px] text-muted">Nothing matches.</li>}
        {list.map((l) => (
          <li key={l.id} className="grid grid-cols-1 gap-x-4 gap-y-0.5 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_150px]">
            <p className="text-[14px] leading-snug">
              <span className="font-medium">{l.actor}</span> · <span className="text-fg/85">{l.summary}</span>
            </p>
            <time dateTime={l.at} title={fullFmt.format(new Date(l.at))} className="text-[12.5px] text-muted sm:text-right">
              {formatRelative(l.at, now)} · <code className="text-[11.5px]">{l.action}</code>
            </time>
          </li>
        ))}
      </ol>
    </div>
  );
}
