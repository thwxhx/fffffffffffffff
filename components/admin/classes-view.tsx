"use client";

import { Plus, Trash2, Undo2 } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { PageHeader, Section } from "@/components/ui/page-header";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/deadlines";
import { className } from "@/lib/class-name";
import type { Batch } from "@/lib/types";
import { subjectSchema } from "@/lib/validation/notes";
import { fieldErrors } from "@/lib/validation/profile";
import { useAdminData } from "./admin-data";

const batchSchema = z.object({
  label: z.string().trim().min(2, "Enter a label, e.g. DS-B.").max(20),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,8}$/, "2–8 letters or digits, e.g. DSB."),
  department: z.string().trim().min(2, "Enter the department.").max(60),
  admissionYear: z.coerce.number().int().min(2000).max(2100),
  namePattern: z.string().trim().refine((v) => v.includes("{sem}"), "Must contain {sem}, e.g. S{sem}DSB."),
  maxSemesters: z.coerce.number().int().min(1).max(12),
  academicYear: z.string().trim().min(4, "e.g. 2026–27").max(12),
});

export function ClassesView() {
  const { batches } = useAdminData();
  const [selected, setSelected] = useState<string | "new">(batches[0]?.id ?? "new");
  const b = batches.find((x) => x.id === selected);

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Classes & subjects" description="Each class moves through semesters on its own schedule. Names come from each class's pattern, so nothing is hard-coded." showOnMobile />
      <div className="mb-6 flex flex-wrap gap-1.5" role="tablist" aria-label="Classes">
        {batches.map((x) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={selected === x.id}
            onClick={() => setSelected(x.id)}
            className={cn("h-9 rounded-full border px-4 text-[13.5px] font-medium", selected === x.id ? "border-accent bg-accent text-accent-fg" : "border-line bg-surface hover:bg-surface-2")}
          >
            {className(x)}
          </button>
        ))}
        <button
          role="tab"
          aria-selected={selected === "new"}
          onClick={() => setSelected("new")}
          className={cn("inline-flex h-9 items-center gap-1 rounded-full border border-dashed px-4 text-[13.5px] font-medium", selected === "new" ? "border-accent text-accent-strong" : "border-line-strong text-muted hover:text-fg")}
        >
          <Plus className="size-4" aria-hidden /> New class
        </button>
      </div>

      {selected === "new" ? (
        <Section title="New class" description="Students choose it when they sign up. It starts at semester 1.">
          <BatchForm onSaved={(id) => setSelected(id)} />
        </Section>
      ) : b ? (
        <div key={b.id}>
          <Section title="Details" description={`Current class name: ${className(b)}`}>
            <BatchForm batch={b} />
          </Section>
          <Section title="Subjects" description={`For ${className(b)} (semester ${b.semester}). The class's CR can manage these too.`}>
            <SubjectsEditor batchId={b.id} />
          </Section>
          <Section title="Semester" description="Promote the class, or reverse an accidental promotion while the new semester is still empty.">
            <Promotion batch={b} />
          </Section>
        </div>
      ) : null}
    </div>
  );
}

function BatchForm({ batch, onSaved }: { batch?: Batch; onSaved?: (id: string) => void }) {
  const { saveBatch, batches } = useAdminData();
  const [f, setF] = useState({
    label: batch?.label ?? "",
    code: batch?.code ?? "",
    department: batch?.department ?? "",
    admissionYear: String(batch?.admissionYear ?? new Date().getFullYear()),
    namePattern: batch?.namePattern ?? "S{sem}",
    maxSemesters: String(batch?.maxSemesters ?? 8),
    academicYear: batch?.academicYear ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const set = (k: keyof typeof f, v: string) => (setF((x) => ({ ...x, [k]: v })), setSaved(false));
  const previewName = f.namePattern.replace("{sem}", String(batch?.semester ?? 1));
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const r = batchSchema.safeParse(f);
        if (!r.success) return setErrors(fieldErrors(r.error));
        if (batches.some((x) => x.id !== batch?.id && x.code === r.data.code)) return setErrors({ code: "Another class already uses this code." });
        if (batch && r.data.maxSemesters < batch.semester) return setErrors({ maxSemesters: `The class is already in semester ${batch.semester}.` });
        const id = batch?.id ?? crypto.randomUUID();
        saveBatch({ id, semester: batch?.semester ?? 1, ...r.data });
        setErrors({});
        setSaved(true);
        onSaved?.(id);
      }}
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Field label="Label" error={errors.label}>{(p) => <Input {...p} value={f.label} onChange={(e) => set("label", e.target.value)} placeholder="DS-B" />}</Field>
        <Field label="Code" error={errors.code}>{(p) => <Input {...p} value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase())} placeholder="DSB" />}</Field>
        <div className="col-span-2 sm:col-span-1">
          <Field label="Department" error={errors.department}>{(p) => <Input {...p} value={f.department} onChange={(e) => set("department", e.target.value)} />}</Field>
        </div>
        <Field label="Name pattern" error={errors.namePattern} hint={!errors.namePattern ? `Shows as ${previewName}` : undefined}>
          {(p) => <Input {...p} value={f.namePattern} onChange={(e) => set("namePattern", e.target.value)} />}
        </Field>
        <Field label="Semesters" error={errors.maxSemesters}>{(p) => <Input {...p} inputMode="numeric" value={f.maxSemesters} onChange={(e) => set("maxSemesters", e.target.value.replace(/\D/g, ""))} />}</Field>
        <Field label="Admission year" error={errors.admissionYear}>{(p) => <Input {...p} inputMode="numeric" value={f.admissionYear} onChange={(e) => set("admissionYear", e.target.value.replace(/\D/g, ""))} />}</Field>
        <Field label="Academic year" error={errors.academicYear}>{(p) => <Input {...p} value={f.academicYear} onChange={(e) => set("academicYear", e.target.value)} placeholder="2026–27" />}</Field>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit">{batch ? "Save details" : "Create class"}</Button>
        {saved && batch && <span className="text-[13px] text-success" role="status">Saved</span>}
      </div>
    </form>
  );
}

function SubjectsEditor({ batchId }: { batchId: string }) {
  const { subjectsByBatch, setSubjects } = useAdminData();
  const subs = subjectsByBatch[batchId] ?? [];
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <div>
      <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
        {subs.length === 0 && <li className="px-4 py-3 text-[13.5px] text-muted">No subjects yet.</li>}
        {subs.map((s) => (
          <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
            <span className="w-20 text-[12.5px] font-medium text-muted">{s.code}</span>
            <span className="flex-1 text-[14px]">{s.name}</span>
            <button type="button" aria-label={`Remove ${s.name}`} onClick={() => setSubjects(batchId, subs.filter((x) => x.id !== s.id))} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger">
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <form
        noValidate
        className="mt-3 grid grid-cols-[minmax(0,1fr)_110px_auto] items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const r = subjectSchema.safeParse({ name, code });
          if (!r.success) return setErrors(fieldErrors(r.error));
          if (subs.some((s) => s.code === r.data.code)) return setErrors({ code: "Code already used." });
          setSubjects(batchId, [...subs, { id: crypto.randomUUID(), ...r.data }]);
          setName("");
          setCode("");
          setErrors({});
        }}
      >
        <div>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Subject name" aria-label="Subject name" aria-invalid={!!errors.name} />
          {errors.name && <p className="mt-1 text-[12px] text-danger">{errors.name}</p>}
        </div>
        <div>
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code" aria-label="Subject code" aria-invalid={!!errors.code} />
          {errors.code && <p className="mt-1 text-[12px] text-danger">{errors.code}</p>}
        </div>
        <Button type="submit" variant="secondary">Add</Button>
      </form>
    </div>
  );
}

function Promotion({ batch }: { batch: Batch }) {
  const { now } = useStudentData();
  const { promotions, promote, revertPromotion, students } = useAdminData();
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const history = promotions.filter((p) => p.batchId === batch.id);
  const latest = history.find((p) => !p.revertedAt);
  const isFinal = batch.semester >= batch.maxSemesters;
  const count = students.filter((s) => s.batchId === batch.id && s.status === "active").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-[14px]">
          {isFinal ? `${className(batch)} is in its final semester.` : <>Next: <span className="font-semibold">{className(batch, batch.semester + 1)}</span> · {count} students</>}
        </p>
        <Button variant="secondary" disabled={isFinal} onClick={() => setConfirm(true)}>Promote to next semester</Button>
      </div>
      {err && <p className="rounded-md bg-tint-amber px-3 py-2 text-[13px] text-warning">{err}</p>}
      {history.length > 0 && (
        <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
          {history.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[14px]">
              <span className={cn("font-medium", p.revertedAt && "text-muted line-through")}>{p.fromName} → {p.toName}</span>
              <span className="flex-1 text-[12.5px] text-muted">{p.studentCount} students · by {p.by} · {formatRelative(p.at, now)}</span>
              {p.revertedAt ? (
                <Badge tone="neutral">Reversed</Badge>
              ) : p.id === latest?.id ? (
                <Button size="sm" variant="ghost" onClick={() => setErr(revertPromotion(p.id))}>
                  <Undo2 className="size-3.5" aria-hidden /> Reverse
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirm}
        title={`Promote ${className(batch)} to ${className(batch, batch.semester + 1)}?`}
        body={`You're about to promote ${className(batch)} to ${className(batch, batch.semester + 1)}. This will update the semester and class association for all ${count} students currently belonging to ${className(batch)}.`}
        confirmLabel="Confirm promotion"
        onCancel={() => setConfirm(false)}
        onConfirm={() => (promote(batch.id), setConfirm(false), setErr(null))}
      />
    </div>
  );
}
