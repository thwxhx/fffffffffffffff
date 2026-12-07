"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import type { Subject } from "@/lib/types";
import { subjectSchema } from "@/lib/validation/notes";
import { fieldErrors } from "@/lib/validation/profile";
import { useCrData } from "./cr-data";

/** Subjects for the class's current semester only. Earlier semesters keep their own. */
export function ManageSubjects() {
  const { subjects, setSubjects, assignments, notes, term } = useCrData();
  const [editing, setEditing] = useState<string | "new" | null>(subjects.length ? null : "new");
  const [toDelete, setToDelete] = useState<Subject | null>(null);

  const usage = (id: string) => ({
    assignments: assignments.filter((a) => a.subjectId === id).length,
    notes: (notes.bySubject[id] ?? []).reduce((n, m) => n + m.notes.length, 0),
  });

  const save = (v: { name: string; code: string }, id?: string) => {
    if (id) setSubjects((ss) => ss.map((s) => (s.id === id ? { ...s, ...v } : s)));
    else setSubjects((ss) => [...ss, { id: crypto.randomUUID(), ...v }]);
    setEditing(null);
  };

  const delUsage = toDelete ? usage(toDelete.id) : null;
  const blocked = !!delUsage && delUsage.assignments > 0;

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader
        title="Subjects"
        description={`Subjects for ${term.className} (semester ${term.semester}). Assignments and notes are filed under these.`}
        actions={editing !== "new" && (
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" aria-hidden /> Add subject
          </Button>
        )}
        showOnMobile
      />

      <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
        {editing === "new" && (
          <li className="p-4">
            <SubjectForm existing={subjects} onSave={(v) => save(v)} onCancel={() => setEditing(null)} />
          </li>
        )}
        {subjects.length === 0 && editing !== "new" && <li className="px-5 py-10 text-center text-[14px] text-muted">No subjects yet.</li>}
        {subjects.map((s) => {
          const u = usage(s.id);
          return editing === s.id ? (
            <li key={s.id} className="p-4">
              <SubjectForm initial={s} existing={subjects} onSave={(v) => save(v, s.id)} onCancel={() => setEditing(null)} />
            </li>
          ) : (
            <li key={s.id} className="flex items-center gap-3 px-4 py-3">
              <span className="tnum w-20 shrink-0 text-[12.5px] font-medium text-muted">{s.code}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium">{s.name}</span>
                <span className="text-[12.5px] text-muted">
                  {u.assignments} assignment{u.assignments === 1 ? "" : "s"} · {u.notes} note{u.notes === 1 ? "" : "s"}
                </span>
              </span>
              <button type="button" onClick={() => setEditing(s.id)} aria-label={`Edit ${s.name}`} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
                <Pencil className="size-4" />
              </button>
              <button type="button" onClick={() => setToDelete(s)} aria-label={`Delete ${s.name}`} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger">
                <Trash2 className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!toDelete}
        tone={blocked ? "primary" : "danger"}
        title={blocked ? "This subject is in use" : `Delete ${toDelete?.name}?`}
        body={
          blocked
            ? `${delUsage!.assignments} assignment${delUsage!.assignments === 1 ? " uses" : "s use"} it. Move or delete ${delUsage!.assignments === 1 ? "that assignment" : "those assignments"} first.`
            : delUsage?.notes
              ? `Its ${delUsage.notes} note${delUsage.notes === 1 ? "" : "s"} will be removed too.`
              : "Nothing else uses it."
        }
        confirmLabel={blocked ? "OK" : "Delete subject"}
        cancelLabel={blocked ? "Close" : "Cancel"}
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete && !blocked) setSubjects((ss) => ss.filter((x) => x.id !== toDelete.id));
          setToDelete(null);
        }}
      />
    </div>
  );
}

function SubjectForm({ initial, existing, onSave, onCancel }: { initial?: Subject; existing: Subject[]; onSave: (v: { name: string; code: string }) => void; onCancel: () => void }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_150px]"
      onSubmit={(e) => {
        e.preventDefault();
        const r = subjectSchema.safeParse({ name, code });
        if (!r.success) return setErrors(fieldErrors(r.error));
        if (existing.some((s) => s.id !== initial?.id && s.code === r.data.code)) return setErrors({ code: "Another subject already uses this code." });
        onSave(r.data);
      }}
    >
      <Field label="Subject name" error={errors.name}>
        {(p) => <Input {...p} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoFocus />}
      </Field>
      <Field label="Code" error={errors.code}>
        {(p) => <Input {...p} value={code} maxLength={12} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MAT101" />}
      </Field>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm">{initial ? "Save" : "Add subject"}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
