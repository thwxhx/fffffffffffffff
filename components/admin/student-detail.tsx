"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CircleCheck, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { useState } from "react";
import { UserAvatar } from "@/components/shell/user-avatar";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Section } from "@/components/ui/page-header";
import { Switch } from "@/components/ui/switch";
import { useStudentData } from "@/components/student/student-data";
import { formatRelative } from "@/lib/deadlines";
import { className } from "@/lib/class-name";
import { parseAdmissionNo } from "@/lib/admission";
import { fieldErrors, profileSchema } from "@/lib/validation/profile";
import { useAdminData } from "./admin-data";
import { AccountBadge, RoleBadge } from "./badges";

export function StudentDetail({ id }: { id: string }) {
  const router = useRouter();
  const { viewer } = useStudentData();
  const d = useAdminData();
  const s = d.studentById(id);
  const [flash, setFlash] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | "grant" | "revoke" | "suspend" | "delete">(null);
  const [deleteText, setDeleteText] = useState("");

  if (!s)
    return (
      <div className="mx-auto max-w-md py-16 text-center">
        <h1 className="text-[18px] font-semibold">Student not found</h1>
        <p className="mt-1.5 text-[14px] text-muted">The account may have been deleted.</p>
        <Link href="/admin/students" className={buttonClass("secondary", "md", "mt-5")}>Back to students</Link>
      </div>
    );

  const grant = d.activeGrantFor(s.id);
  const isSelf = s.id === viewer.id;
  const done = (msg: string) => setFlash(msg);
  const cls = d.batchName(s.batchId);

  return (
    <div className="mx-auto max-w-[900px]">
      <Link href={`/admin/students?class=${s.batchId}`} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Students
      </Link>

      <header className="mb-6 flex flex-wrap items-center gap-4">
        <UserAvatar name={s.fullName} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[22px] font-semibold tracking-[-0.02em]">{s.fullName}</h1>
          <p className="truncate text-[13.5px] text-muted">{s.email} · {cls} · Roll {s.rollNo ?? "—"}{s.admissionNo && ` · ${s.admissionNo.toUpperCase()}`}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <RoleBadge role={s.role} isCr={!!grant} />
            <AccountBadge status={s.status} />
          </div>
        </div>
      </header>

      {flash && (
        <div role="status" className="mb-6 flex items-center gap-2 rounded-[var(--radius-card)] bg-tint-green px-4 py-2.5 text-[14px]">
          <CircleCheck className="size-4 text-success" aria-hidden /> {flash}
        </div>
      )}

      {s.status === "pending" && (
        <div className="mb-6 flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-line bg-tint-amber px-4 py-3">
          <p className="flex-1 text-[14px]">This registration is waiting for your approval.</p>
          <Button size="sm" onClick={() => (d.setStatus(s.id, "active"), done("Registration approved."))}>Approve</Button>
          <Button size="sm" variant="secondary" onClick={() => (d.rejectRegistration(s.id), router.push("/admin/students"))}>Reject</Button>
        </div>
      )}

      <Section title="Details" description="Roll numbers are unique within the class; admission numbers are unique across the college.">
        <DetailsForm key={`${s.fullName}-${s.rollNo}-${s.admissionNo}`} id={s.id} fullName={s.fullName} rollNo={s.rollNo} admissionNo={s.admissionNo} onSaved={() => done("Details saved.")} />
      </Section>

      <Section title="Class" description="Moving a student gives them the new class's current work and removes access to the old class's. Their past completions are kept.">
        <MoveForm key={s.batchId} id={s.id} currentBatchId={s.batchId} rollNo={s.rollNo} isCr={!!grant} onMoved={(to) => done(`Moved to ${to}.`)} />
      </Section>

      <Section title="Class rep access" description={`Only you can grant or remove this. It takes effect on their next click.`}>
        {s.role === "admin" ? (
          <p className="text-[14px] text-muted">Admins already have full access.</p>
        ) : grant ? (
          <div className="space-y-4">
            <p className="text-[14px]">
              Class rep for <span className="font-semibold">{d.batchName(grant.batchId)}</span> since {formatRelative(grant.grantedAt, new Date())}.
            </p>
            <label className="flex items-center gap-3">
              <Switch checked={grant.canViewIndividual} onChange={(v) => d.setIndividualAccess(grant.id, v)} label="Can see each student's progress" />
              <span className="text-[14px]">Can see each student&apos;s progress <span className="text-muted">(otherwise class totals only)</span></span>
            </label>
            <Button variant="secondary" onClick={() => setConfirm("revoke")}>
              <ShieldOff className="size-4" aria-hidden /> Revoke CR access
            </Button>
          </div>
        ) : (
          <Button onClick={() => setConfirm("grant")} disabled={s.status !== "active"}>
            <ShieldCheck className="size-4" aria-hidden /> Grant CR access for {cls}
          </Button>
        )}
      </Section>

      <Section title="Send a notification" description="Goes only to this student.">
        <NotifyForm id={s.id} onSent={() => done("Notification sent.")} />
      </Section>

      <Section title="Account">
        <div className="space-y-4">
          {s.status !== "pending" && (
            <div className="flex flex-wrap items-center gap-3">
              <p className="flex-1 text-[14px] text-muted">
                {s.status === "suspended" ? "Suspended accounts can't sign in. Their data is kept." : "Suspend to block sign-in without deleting anything."}
              </p>
              {s.status === "suspended" ? (
                <Button variant="secondary" onClick={() => (d.setStatus(s.id, "active"), done("Account reactivated."))}>Reactivate</Button>
              ) : (
                <Button variant="secondary" disabled={isSelf} onClick={() => setConfirm("suspend")}>Suspend account</Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-danger/30 px-4 py-3">
            <p className="flex-1 text-[14px]">
              <span className="font-medium text-danger">Delete account</span>
              <span className="block text-[13px] text-muted">Removes their sign-in, progress and notifications. The activity log keeps their name for audit.</span>
            </p>
            <Button variant="danger" disabled={isSelf} onClick={() => setConfirm("delete")}>
              <Trash2 className="size-4" aria-hidden /> Delete
            </Button>
          </div>
          {isSelf && <p className="text-[12.5px] text-muted">You can&apos;t suspend or delete your own account.</p>}
        </div>
      </Section>

      <ConfirmDialog
        open={confirm === "grant"}
        title={`Make ${s.fullName} a class rep?`}
        body={`They'll be able to publish assignments, notes and notifications for ${cls}, and see class progress.`}
        confirmLabel="Grant CR access"
        onCancel={() => setConfirm(null)}
        onConfirm={() => (d.grantCr(s.id), setConfirm(null), done(`${s.fullName} is now a class rep for ${cls}.`))}
      />
      <ConfirmDialog
        open={confirm === "revoke"}
        tone="danger"
        title="Revoke CR access?"
        body={`${s.fullName} will immediately lose CR tools for ${cls}. Assignments they published stay.`}
        confirmLabel="Revoke access"
        onCancel={() => setConfirm(null)}
        onConfirm={() => (grant && d.revokeCr(grant.id), setConfirm(null), done("CR access revoked."))}
      />
      <ConfirmDialog
        open={confirm === "suspend"}
        tone="danger"
        title="Suspend this account?"
        body={`${s.fullName} won't be able to sign in until you reactivate them.`}
        confirmLabel="Suspend"
        onCancel={() => setConfirm(null)}
        onConfirm={() => (d.setStatus(s.id, "suspended"), setConfirm(null), done("Account suspended."))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        tone="danger"
        title="Delete this account permanently?"
        body={
          <div className="space-y-3">
            <p>This can&apos;t be undone. To confirm, type their email:</p>
            <p className="font-medium text-fg">{s.email}</p>
            <Input value={deleteText} onChange={(e) => setDeleteText(e.target.value)} aria-label="Type the email to confirm" autoComplete="off" />
          </div>
        }
        confirmLabel="Delete account"
        busy={deleteText.trim().toLowerCase() !== s.email}
        onCancel={() => (setConfirm(null), setDeleteText(""))}
        onConfirm={() => {
          if (deleteText.trim().toLowerCase() !== s.email) return;
          d.deleteStudent(s.id);
          router.push(`/admin/students?class=${s.batchId}`);
        }}
      />
    </div>
  );
}

function DetailsForm({ id, fullName, rollNo, admissionNo, onSaved }: { id: string; fullName: string; rollNo: number | null; admissionNo: string | null; onSaved: () => void }) {
  const { updateStudent, settings } = useAdminData();
  const [name, setName] = useState(fullName);
  const [roll, setRoll] = useState(rollNo?.toString() ?? "");
  const [adm, setAdm] = useState(admissionNo ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const dirty = name.trim() !== fullName || roll !== (rollNo?.toString() ?? "") || adm.trim().toLowerCase() !== (admissionNo ?? "");
  const parsed = adm.trim() ? parseAdmissionNo(adm, settings.admission) : null;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const r = profileSchema.safeParse({ fullName: name, rollNo: roll });
        if (!r.success) return setErrors(fieldErrors(r.error));
        if (parsed && !parsed.ok) return setErrors({ admissionNo: parsed.error });
        const err = updateStudent(id, { fullName: r.data.fullName, rollNo: r.data.rollNo, admissionNo: parsed?.ok ? parsed.data.value : null });
        if (err) return setErrors(err.startsWith("Admission") ? { admissionNo: err } : { rollNo: err });
        setErrors({});
        onSaved();
      }}
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Field label="Full name" error={errors.fullName}>{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Roll number" error={errors.rollNo}>{(p) => <Input {...p} inputMode="numeric" value={roll} onChange={(e) => setRoll(e.target.value.replace(/\D/g, ""))} />}</Field>
      </div>
      <Field
        label="Admission number"
        optional
        error={errors.admissionNo}
        hint={!errors.admissionNo ? (parsed?.ok ? `${parsed.data.year} · ${parsed.data.branch.name}` : "e.g. b26co152") : undefined}
      >
        {(p) => <Input {...p} value={adm} onChange={(e) => setAdm(e.target.value.replace(/\s/g, ""))} className="w-56 max-w-full uppercase" />}
      </Field>
      <Button type="submit" disabled={!dirty}>Save details</Button>
    </form>
  );
}

function MoveForm({ id, currentBatchId, rollNo, isCr, onMoved }: { id: string; currentBatchId: string; rollNo: number | null; isCr: boolean; onMoved: (to: string) => void }) {
  const { batches, moveStudent, batchName } = useAdminData();
  const [to, setTo] = useState("");
  const [roll, setRoll] = useState(rollNo?.toString() ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-[14px]">Current class: <span className="font-semibold">{batchName(currentBatchId)}</span></p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_140px_auto] sm:items-end">
        <Field label="Move to">
          {(p) => (
            <Select {...p} value={to} onChange={(e) => (setTo(e.target.value), setErr(null))}>
              <option value="">Choose a class</option>
              {batches.filter((b) => b.id !== currentBatchId).map((b) => (
                <option key={b.id} value={b.id}>{className(b)} · {b.department}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Roll no. there" error={null}>{(p) => <Input {...p} inputMode="numeric" value={roll} onChange={(e) => (setRoll(e.target.value.replace(/\D/g, "")), setErr(null))} />}</Field>
        <Button variant="secondary" disabled={!to} onClick={() => setConfirming(true)}>Move student</Button>
      </div>
      {err && <p className="text-[12.5px] text-danger">{err}</p>}
      <ConfirmDialog
        open={confirming}
        title={`Move to ${to ? batchName(to) : ""}?`}
        body={`They'll see ${to ? batchName(to) : ""}'s current assignments and notes and lose access to ${batchName(currentBatchId)}'s.${isCr ? " Their CR access for the old class will end." : ""}`}
        confirmLabel="Move student"
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          const e = moveStudent(id, to, roll ? Number(roll) : null, "admin move");
          if (e) return setErr(e);
          onMoved(batchName(to));
          setTo("");
        }}
      />
    </div>
  );
}

function NotifyForm({ id, onSent }: { id: string; onSent: () => void }) {
  const { notifyStudent } = useAdminData();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      noValidate
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim().length < 3 || !body.trim()) return setErr("Add a title (3+ characters) and a message.");
        notifyStudent(id, title.trim());
        setTitle("");
        setBody("");
        setErr(null);
        onSent();
      }}
    >
      <Input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Title" aria-label="Notification title" />
      <Textarea value={body} rows={3} maxLength={1000} onChange={(e) => setBody(e.target.value)} placeholder="Message" aria-label="Notification message" />
      {err && <p className="text-[12.5px] text-danger">{err}</p>}
      <Button type="submit" variant="secondary">Send notification</Button>
    </form>
  );
}
