"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Info, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { EMPTY_SELECTION, resolveSelection, type Selection } from "@/lib/recipients";
import { CATEGORY_LABEL, PRIORITY_LABEL, type Audience, type Category, type CrAssignment, type Priority } from "@/lib/types";
import { assignmentSchema, localDateInput, localTimeInput, toDueDate } from "@/lib/validation/assignment";
import { fieldErrors } from "@/lib/validation/profile";
import { useCrData } from "./cr-data";
import { RecipientSelector } from "./recipient-selector";

export function AssignmentForm({ existing }: { existing?: CrAssignment }) {
  const router = useRouter();
  const { roster, subjects, saveAssignment, term } = useCrData();
  const now = new Date();
  const due = existing ? new Date(existing.dueAt) : null;

  const [f, setF] = useState({
    title: existing?.title ?? "",
    description: existing?.description ?? "",
    subjectId: existing?.subjectId ?? "",
    category: (existing?.category ?? "assignment") as Category,
    priority: (existing?.priority ?? "normal") as Priority,
    assignedOn: existing?.assignedOn ?? localDateInput(now),
    dueDate: due ? localDateInput(due) : "",
    dueTime: due ? localTimeInput(due) : "23:59",
    attachmentUrl: existing?.attachmentUrl ?? "",
    facultyName: existing?.facultyName ?? "",
  });
  const [audience, setAudience] = useState<Audience>(existing?.audience ?? "class");
  const [selection, setSelection] = useState<Selection>(
    existing?.audience === "selected" ? { ...EMPTY_SELECTION, individuals: existing.recipientIds } : EMPTY_SELECTION,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const recipients = useMemo(() => (audience === "class" ? roster : resolveSelection(selection, roster)), [audience, selection, roster]);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const deadlineChanged = existing && f.dueDate && toDueDate(f.dueDate, f.dueTime).toISOString() !== new Date(existing.dueAt).toISOString();
  const dueInPast = f.dueDate && toDueDate(f.dueDate, f.dueTime) < now;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = assignmentSchema.safeParse({ ...f, audience, recipientCount: recipients.length });
    if (!r.success) {
      const errs = fieldErrors(r.error);
      setErrors(errs);
      document.getElementById(`f-${Object.keys(errs)[0]}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBusy(true);
    const v = r.data;
    const stamp = new Date().toISOString();
    // Stage 3: one call to publish_assignment / update_assignment. It re-checks CR rights,
    // re-resolves recipients against the real class list, notifies students and logs the action.
    const saved: CrAssignment = {
      id: existing?.id ?? crypto.randomUUID(),
      title: v.title,
      description: v.description || null,
      subjectId: v.subjectId,
      category: v.category,
      priority: v.priority,
      assignedOn: v.assignedOn,
      dueAt: toDueDate(v.dueDate, v.dueTime).toISOString(),
      attachmentUrl: v.attachmentUrl || null,
      facultyName: v.facultyName || null,
      audience,
      recipientIds: audience === "selected" ? recipients.map((s) => s.id) : [],
      createdAt: existing?.createdAt ?? stamp,
      updatedAt: stamp,
      completions: existing?.completions ?? {},
    };
    saveAssignment(saved);
    router.push(`/cr/assignments/${saved.id}?${existing ? "updated" : "published"}=1`);
  };

  return (
    <div className="mx-auto max-w-[760px]">
      <Link href="/cr/assignments" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Manage assignments
      </Link>
      <PageHeader
        title={existing ? "Edit assignment" : "Create assignment"}
        description={existing ? "Changes reach every recipient straight away." : `Publish to ${term.className} in one step. Every student gets their own completion status.`}
        showOnMobile
      />

      {subjects.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-line-strong p-6 text-center">
          <p className="text-[14px]">Add your semester&apos;s subjects before creating assignments.</p>
          <Link href="/cr/subjects" className={buttonClass("primary", "md", "mt-4")}>
            Set up subjects
          </Link>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="space-y-6">
          <div className="space-y-4">
            <div id="f-title">
              <Field label="Title" error={errors.title}>
                {(p) => <Input {...p} value={f.title} maxLength={150} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Tutorial 4 – Multiple integrals" />}
              </Field>
            </div>
            <Field label="Instructions" optional error={errors.description}>
              {(p) => <Textarea {...p} rows={4} value={f.description} maxLength={5000} onChange={(e) => set("description", e.target.value)} placeholder="What to do, how to submit, page numbers…" />}
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div id="f-subjectId" className="sm:col-span-3 md:col-span-1">
                <Field label="Subject" error={errors.subjectId}>
                  {(p) => (
                    <Select {...p} value={f.subjectId} onChange={(e) => set("subjectId", e.target.value)}>
                      <option value="">Choose…</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
              <Field label="Category" error={errors.category}>
                {(p) => (
                  <Select {...p} value={f.category} onChange={(e) => set("category", e.target.value as Category)}>
                    {(Object.keys(CATEGORY_LABEL) as Category[]).map((c) => (
                      <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                    ))}
                  </Select>
                )}
              </Field>
              <div>
                <p className="mb-1.5 text-[13px] font-medium" id="prio-label">Priority</p>
                <div role="radiogroup" aria-labelledby="prio-label" className="grid h-10 grid-cols-3 gap-0.5 rounded-[var(--radius-ctl)] border border-line-strong bg-input p-0.5">
                  {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      role="radio"
                      aria-checked={f.priority === p}
                      onClick={() => set("priority", p)}
                      className={cn(
                        "rounded-md text-[12.5px] font-medium transition-colors",
                        f.priority === p
                          ? p === "urgent" ? "bg-tint-red text-danger" : p === "important" ? "bg-tint-amber text-warning" : "bg-accent-soft text-fg"
                          : "text-muted hover:text-fg",
                      )}
                    >
                      {PRIORITY_LABEL[p]}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-6 sm:grid-cols-3">
            <Field label="Assigned on" error={errors.assignedOn}>
              {(p) => <Input {...p} type="date" value={f.assignedOn} onChange={(e) => set("assignedOn", e.target.value)} />}
            </Field>
            <div id="f-dueDate">
              <Field label="Deadline date" error={errors.dueDate}>
                {(p) => <Input {...p} type="date" value={f.dueDate} min={f.assignedOn} onChange={(e) => set("dueDate", e.target.value)} />}
              </Field>
            </div>
            <Field label="Deadline time" error={errors.dueTime}>
              {(p) => <Input {...p} type="time" value={f.dueTime} onChange={(e) => set("dueTime", e.target.value)} />}
            </Field>
            {(dueInPast || deadlineChanged) && (
              <p className="flex items-start gap-2 text-[12.5px] text-muted sm:col-span-3">
                <Info className="mt-px size-4 shrink-0" aria-hidden />
                {dueInPast
                  ? "This deadline has already passed, so it will show as overdue for anyone who hasn't completed it."
                  : "Every recipient will get a notification that the deadline changed."}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-6 sm:grid-cols-2">
            <div id="f-attachmentUrl">
              <Field label="Attachment or reference link" optional error={errors.attachmentUrl}>
                {(p) => <Input {...p} type="url" inputMode="url" value={f.attachmentUrl} onChange={(e) => set("attachmentUrl", e.target.value)} placeholder="https://drive.google.com/…" />}
              </Field>
            </div>
            <Field label="Faculty" optional error={errors.facultyName}>
              {(p) => <Input {...p} value={f.facultyName} maxLength={80} onChange={(e) => set("facultyName", e.target.value)} placeholder="e.g. Dr. Name" />}
            </Field>
          </div>

          <div id="f-recipients" className="border-t border-line pt-6">
            <RecipientSelector
              roster={roster}
              audience={audience}
              onAudienceChange={setAudience}
              selection={selection}
              onSelectionChange={(s) => (setSelection(s), setErrors((e) => ({ ...e, recipients: "" })))}
              error={errors.recipients || null}
            />
          </div>

          <div className="sticky bottom-16 z-20 -mx-4 flex items-center gap-3 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur-md sm:mx-0 sm:px-0 lg:bottom-0">
            <p className="hidden text-[13px] text-muted sm:block">
              {audience === "class" ? `Everyone in ${term.className}` : `${recipients.length} selected`} · {recipients.length} student{recipients.length === 1 ? "" : "s"}
            </p>
            <div className="ml-auto flex gap-2">
              <Link href="/cr/assignments" className={buttonClass("ghost")}>
                Cancel
              </Link>
              <Button type="submit" disabled={busy}>
                <Send className="size-4" aria-hidden />
                {existing ? "Save changes" : `Publish to ${recipients.length} student${recipients.length === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
