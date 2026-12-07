"use client";

import Link from "next/link";
import { ArrowRight, Bug, ScrollText, Shuffle, UserPlus } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { useStudentData } from "@/components/student/student-data";
import { formatRelative } from "@/lib/deadlines";
import { className } from "@/lib/class-name";
import { useAdminData } from "./admin-data";

export function AdminOverview() {
  const { now } = useStudentData();
  const { students, batches, grants, requests, bugs, logs, assignments, settings } = useAdminData();
  const pendingAccounts = students.filter((s) => s.status === "pending");
  const openRequests = requests.filter((r) => r.status === "pending");
  const openBugs = bugs.filter((b) => b.status === "pending" || b.status === "reviewing");

  const stats = [
    { label: "Active students", value: students.filter((s) => s.status === "active").length, href: "/admin/students" },
    { label: "Classes", value: batches.length, href: "/admin/classes" },
    { label: "Class reps", value: grants.length, href: "/admin/reps" },
    { label: "Live assignments", value: assignments.filter((a) => !a.deletedAt).length, href: "/admin/assignments" },
  ];
  const attention = [
    { icon: UserPlus, label: "Registrations awaiting approval", count: pendingAccounts.length, href: "/admin/students?status=pending", hide: !settings.requireApproval && pendingAccounts.length === 0 },
    { icon: Shuffle, label: "Class change requests", count: openRequests.length, href: "/admin/requests" },
    { icon: Bug, label: "Open bug reports", count: openBugs.length, href: "/admin/bugs" },
  ].filter((x) => !x.hide);

  return (
    <div className="mx-auto max-w-[1200px]">
      <header className="mb-6">
        <p className="text-[13px] font-medium text-accent-strong">Administration</p>
        <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.02em]">Overview</h1>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="bg-surface px-5 py-4 hover:bg-surface-2">
            <dt className="text-[13px] text-muted">{s.label}</dt>
            <dd className="tnum mt-1 text-[26px] leading-none font-semibold tracking-[-0.02em]">{s.value}</dd>
          </Link>
        ))}
      </dl>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className="space-y-6">
          <section>
            <h2 className="mb-2 text-[15px] font-semibold">Needs your attention</h2>
            <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
              {attention.map((a) => (
                <li key={a.label}>
                  <Link href={a.href} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                    <a.icon className="size-[18px] text-muted" aria-hidden />
                    <span className="flex-1 text-[14px]">{a.label}</span>
                    <span className={`tnum inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-[12px] font-semibold ${a.count ? "bg-tint-amber text-warning" : "bg-surface-2 text-muted"}`}>{a.count}</span>
                    <ArrowRight className="size-4 text-faint" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-[15px] font-semibold">Classes</h2>
            <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
              {batches.map((b) => {
                const n = students.filter((s) => s.batchId === b.id && s.status === "active").length;
                const crs = grants.filter((g) => g.batchId === b.id).length;
                return (
                  <li key={b.id}>
                    <Link href={`/admin/students?class=${b.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                      <span className="w-16 text-[14px] font-semibold">{className(b)}</span>
                      <span className="flex-1 text-[13px] text-muted">{b.department}</span>
                      <span className="tnum text-[12.5px] text-muted">{n} students · {crs} CR{crs === 1 ? "" : "s"}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <Panel icon={<ScrollText />} title="Recent activity" href="/admin/activity" bodyClassName="pt-0">
          <ul className="divide-y divide-line">
            {logs.slice(0, 8).map((l) => (
              <li key={l.id} className="flex items-start gap-3 py-2.5">
                <p className="min-w-0 flex-1 text-[13.5px] leading-snug">
                  <span className="font-medium">{l.actor}</span> <span className="text-fg/80">{l.summary.charAt(0).toLowerCase() + l.summary.slice(1)}</span>
                </p>
                <time dateTime={l.at} className="shrink-0 text-[12px] text-muted">{formatRelative(l.at, now)}</time>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
