"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { PillTabs } from "@/components/ui/pill-tabs";
import { useStudentData } from "@/components/student/student-data";
import { formatRelative } from "@/lib/deadlines";
import type { AdminClassRequest, RequestStatus } from "@/lib/types";
import { useAdminData } from "./admin-data";

const TONE: Record<RequestStatus, Tone> = { pending: "amber", approved: "green", rejected: "red", cancelled: "neutral" };

/** Class change requests. Approving actually moves the student (one transaction in Stage 3). */
export function RequestsView() {
  const { requests } = useAdminData();
  const [tab, setTab] = useState<"pending" | "done">("pending");
  const list = requests
    .filter((r) => (tab === "pending" ? r.status === "pending" : r.status !== "pending"))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader title="Class change requests" description="Students can't change their own class. They ask here, and you decide." showOnMobile />
      <PillTabs
        label="Show"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "pending", label: "Pending", count: requests.filter((r) => r.status === "pending").length },
          { value: "done", label: "Reviewed", count: requests.filter((r) => r.status !== "pending").length },
        ]}
      />
      <ul className="mt-4 space-y-3">
        {list.length === 0 && <li className="py-12 text-center text-[14px] text-muted">{tab === "pending" ? "No pending requests." : "Nothing reviewed yet."}</li>}
        {list.map((r) => <RequestCard key={r.id} r={r} />)}
      </ul>
    </div>
  );
}

function RequestCard({ r }: { r: AdminClassRequest }) {
  const { now } = useStudentData();
  const { studentById, batchName, decideRequest } = useAdminData();
  const s = studentById(r.studentId);
  const [response, setResponse] = useState("");
  const [needRoll, setNeedRoll] = useState<string | null>(null);
  const [roll, setRoll] = useState("");

  const decide = (approve: boolean) => {
    const err = decideRequest(r.id, approve, response.trim(), approve && roll ? Number(roll) : null);
    if (err) setNeedRoll(err);
  };

  return (
    <li className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          {s ? (
            <Link href={`/admin/students/${s.id}`} className="text-[14.5px] font-semibold hover:text-accent-strong">{s.fullName}</Link>
          ) : (
            <span className="text-[14.5px] font-semibold text-muted">Deleted account</span>
          )}
          <p className="text-[12.5px] text-muted">{s?.email} · roll {s?.rollNo ?? "—"} · {formatRelative(r.createdAt, now)}</p>
        </div>
        <Badge tone={TONE[r.status]}>{r.status[0].toUpperCase() + r.status.slice(1)}</Badge>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[14px]">
        <span className="font-medium">{batchName(r.fromBatchId)}</span>
        <ArrowRight className="size-4 text-muted" aria-hidden />
        <span className="font-semibold text-accent-strong">{batchName(r.toBatchId)}</span>
      </p>
      <p className="mt-2 text-[13.5px] text-fg/85">{r.reason ? `“${r.reason}”` : <span className="text-muted">No reason given.</span>}</p>

      {r.status === "pending" ? (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <Textarea rows={2} value={response} maxLength={300} onChange={(e) => setResponse(e.target.value)} placeholder="Reply to the student (optional)" aria-label="Response to the student" />
          {needRoll && (
            <div className="rounded-md bg-tint-amber px-3 py-2">
              <p className="text-[13px] text-warning">{needRoll}</p>
              <Input className="mt-2 w-40" inputMode="numeric" value={roll} onChange={(e) => setRoll(e.target.value.replace(/\D/g, ""))} placeholder="New roll number" aria-label="New roll number" />
            </div>
          )}
          <div className="flex gap-2">
            <Button size="sm" onClick={() => decide(true)} disabled={!s}>Approve &amp; move</Button>
            <Button size="sm" variant="secondary" onClick={() => decide(false)}>Reject</Button>
          </div>
        </div>
      ) : (
        r.adminResponse && <p className="mt-3 rounded-md bg-surface-2 px-3 py-2 text-[13px]">Your reply: {r.adminResponse}</p>
      )}
    </li>
  );
}
