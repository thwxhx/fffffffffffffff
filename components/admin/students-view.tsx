"use client";

import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { className } from "@/lib/class-name";
import type { AccountStatus, AdminStudent } from "@/lib/types";
import { useAdminData } from "./admin-data";
import { AccountBadge, RoleBadge } from "./badges";

const dateFmt = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

type RoleFilter = "all" | "student" | "cr" | "admin";

export function StudentsView({ initialClass, initialStatus }: { initialClass?: string; initialStatus?: string }) {
  const { batches, students, activeGrantFor, setStatus, rejectRegistration } = useAdminData();
  const [batchId, setBatchId] = useState(batches.some((b) => b.id === initialClass) ? initialClass! : batches[0]?.id ?? "");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [status, setStatusFilter] = useState<AccountStatus | "all">(
    initialStatus === "pending" || initialStatus === "active" || initialStatus === "suspended" ? initialStatus : "all",
  );
  const [rejecting, setRejecting] = useState<AdminStudent | null>(null);

  const roleOf = (s: AdminStudent): RoleFilter => (s.role === "admin" ? "admin" : activeGrantFor(s.id) ? "cr" : "student");
  const counts = useMemo(() => {
    const m: Record<string, { all: number; pending: number }> = {};
    for (const s of students) {
      m[s.batchId] ??= { all: 0, pending: 0 };
      m[s.batchId].all++;
      if (s.status === "pending") m[s.batchId].pending++;
    }
    return m;
  }, [students]);

  const term = q.trim().toLowerCase();
  // Search looks across every class, so you can find someone without knowing their class.
  const list = students
    .filter((s) => (term ? true : s.batchId === batchId))
    .filter((s) => !term || s.fullName.toLowerCase().includes(term) || s.email.includes(term) || String(s.rollNo ?? "") === term || (s.admissionNo ?? "").includes(term))
    .filter((s) => role === "all" || roleOf(s) === role)
    .filter((s) => status === "all" || s.status === status)
    .sort((a, b) => (a.status === "pending" ? -1 : 0) - (b.status === "pending" ? -1 : 0) || (a.rollNo ?? 999) - (b.rollNo ?? 999));

  const batch = batches.find((b) => b.id === batchId);

  return (
    <div className="mx-auto max-w-[1200px]">
      <PageHeader title="Students" description="Organised by class. Search looks across all classes." showOnMobile />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
        {/* Class picker */}
        <nav aria-label="Classes" className="max-lg:hidden">
          <p className="mb-2 px-1 text-[12px] font-semibold tracking-[0.05em] text-faint uppercase">Classes</p>
          <ul className="space-y-0.5">
            {batches.map((b) => (
              <li key={b.id}>
                <button
                  type="button"
                  onClick={() => (setBatchId(b.id), setQ(""))}
                  aria-current={b.id === batchId && !term ? "true" : undefined}
                  className={cn("flex w-full items-center gap-2 rounded-[10px] px-3 py-2 text-left text-[14px]", b.id === batchId && !term ? "bg-accent-soft font-semibold" : "hover:bg-surface-2")}
                >
                  <span className="flex-1">{className(b)}</span>
                  {counts[b.id]?.pending ? <span className="size-2 rounded-full bg-warning" aria-label="Has pending registrations" /> : null}
                  <span className="tnum text-[12.5px] font-normal text-muted">{counts[b.id]?.all ?? 0}</span>
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="min-w-0">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_150px_170px]">
            <Select value={batchId} onChange={(e) => (setBatchId(e.target.value), setQ(""))} aria-label="Class" className="col-span-2 lg:hidden">
              {batches.map((b) => (
                <option key={b.id} value={b.id}>{className(b)} · {b.department}</option>
              ))}
            </Select>
            <div className="relative col-span-2 sm:col-span-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name, email, roll or admission no."
                aria-label="Search students"
                className="h-10 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-9 text-[14px] outline-none placeholder:text-faint focus:border-accent focus:ring-3 focus:ring-accent/15"
              />
            </div>
            <Select value={role} onChange={(e) => setRole(e.target.value as RoleFilter)} aria-label="Role">
              <option value="all">All roles</option>
              <option value="student">Students</option>
              <option value="cr">Class reps</option>
              <option value="admin">Admins</option>
            </Select>
            <Select value={status} onChange={(e) => setStatusFilter(e.target.value as AccountStatus | "all")} aria-label="Account status">
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="pending">Awaiting approval</option>
              <option value="suspended">Suspended</option>
            </Select>
          </div>

          <p className="mt-4 mb-2 text-[13px] text-muted">
            {term ? `${list.length} result${list.length === 1 ? "" : "s"} across all classes` : `${batch ? className(batch) : ""} · ${list.length} shown`}
          </p>

          <div className="rounded-[var(--radius-card)] border border-line bg-surface">
            <div className="hidden grid-cols-[44px_minmax(0,1.3fr)_minmax(0,1.2fr)_110px_120px_100px_20px] gap-3 border-b border-line px-4 py-2.5 text-[12.5px] font-medium text-muted xl:grid">
              <span>Roll</span><span>Name</span><span>Email</span><span>Role</span><span>Status</span><span>Joined</span><span />
            </div>
            {list.length === 0 ? (
              <p className="px-5 py-12 text-center text-[14px] text-muted">No students match.</p>
            ) : (
              <ul className="divide-y divide-line">
                {list.map((s) => (
                  <li key={s.id} className="relative">
                    <Link
                      href={`/admin/students/${s.id}`}
                      className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-surface-2 xl:grid-cols-[44px_minmax(0,1.3fr)_minmax(0,1.2fr)_110px_120px_100px_20px]"
                    >
                      <span className="tnum text-[13px] text-muted">{s.rollNo ?? "—"}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-[14px] font-medium">{s.fullName}</span>
                        {term && <span className="block truncate text-[12px] text-muted max-xl:hidden">{className(batches.find((b) => b.id === s.batchId)!)}</span>}
                        <span className="block truncate text-[12.5px] text-muted xl:hidden">{s.email}{term && ` · ${className(batches.find((b) => b.id === s.batchId)!)}`}</span>
                      </span>
                      <span className="hidden truncate text-[13px] text-muted xl:block">{s.email}</span>
                      <span className="hidden xl:block"><RoleBadge role={s.role} isCr={!!activeGrantFor(s.id)} /></span>
                      <span className="justify-self-end xl:justify-self-start"><AccountBadge status={s.status} /></span>
                      <span className="tnum hidden text-[12.5px] text-muted xl:block">{dateFmt.format(new Date(s.createdAt))}</span>
                      <ChevronRight className="hidden size-4 text-faint xl:block" aria-hidden />
                    </Link>
                    {s.status === "pending" && (
                      <div className="flex gap-2 px-4 pb-3 pl-[64px]">
                        <Button size="sm" onClick={() => setStatus(s.id, "active")}>Approve</Button>
                        <Button size="sm" variant="secondary" onClick={() => setRejecting(s)}>Reject</Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!rejecting}
        tone="danger"
        title="Reject this registration?"
        body={rejecting && <>{rejecting.fullName} ({rejecting.email}) won&apos;t get access. They can register again later.</>}
        confirmLabel="Reject"
        onCancel={() => setRejecting(null)}
        onConfirm={() => {
          if (rejecting) rejectRegistration(rejecting.id);
          setRejecting(null);
        }}
      />
    </div>
  );
}
