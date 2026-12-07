"use client";

import { ExternalLink, FileText, FolderPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import type { Note, NoteModule } from "@/lib/types";
import { moduleSchema, noteSchema } from "@/lib/validation/notes";
import { fieldErrors } from "@/lib/validation/profile";
import { useCrData } from "./cr-data";

const EXTRA = "__extra";

export function ManageNotes() {
  const { subjects, notes, setNotes, term } = useCrData();
  const [scope, setScope] = useState<string>(subjects[0]?.id ?? EXTRA);
  const [newModule, setNewModule] = useState("");
  const [moduleErr, setModuleErr] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ kind: "module"; m: NoteModule } | { kind: "note"; m: NoteModule; n: Note } | null>(null);

  const modules = scope === EXTRA ? notes.extra : (notes.bySubject[scope] ?? []);
  const setModules = (fn: (m: NoteModule[]) => NoteModule[]) =>
    setNotes((s) => (scope === EXTRA ? { ...s, extra: fn(s.extra) } : { ...s, bySubject: { ...s.bySubject, [scope]: fn(s.bySubject[scope] ?? []) } }));

  const addModule = (e: React.FormEvent) => {
    e.preventDefault();
    const r = moduleSchema.safeParse({ name: newModule });
    if (!r.success) return setModuleErr(r.error.issues[0].message);
    if (modules.some((m) => m.name.toLowerCase() === r.data.name.toLowerCase())) return setModuleErr("A module with this name already exists.");
    setModules((ms) => [...ms, { id: crypto.randomUUID(), name: r.data.name, notes: [] }]);
    setNewModule("");
    setModuleErr(null);
  };

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Manage notes" description={`Google Drive links for ${term.className}, organised by subject and module. Students see them under Notes.`} showOnMobile />

      <div className="flex flex-wrap items-end gap-3">
        <label className="w-full sm:w-72">
          <span className="mb-1.5 block text-[13px] font-medium">Section</span>
          <Select value={scope} onChange={(e) => setScope(e.target.value)}>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
            <option value={EXTRA}>Extra notes (not tied to a subject)</option>
          </Select>
        </label>
        <form onSubmit={addModule} className="flex flex-1 items-start gap-2" noValidate>
          <div className="flex-1">
            <span className="mb-1.5 block text-[13px] font-medium">New module</span>
            <Input value={newModule} onChange={(e) => (setNewModule(e.target.value), setModuleErr(null))} placeholder="e.g. Module 4, Additional resources" aria-invalid={!!moduleErr} aria-label="New module name" />
            {moduleErr && <p className="mt-1.5 text-[12.5px] text-danger">{moduleErr}</p>}
          </div>
          <Button type="submit" variant="secondary" className="mt-[26px]">
            <FolderPlus className="size-4" aria-hidden /> Add module
          </Button>
        </form>
      </div>

      <div className="mt-6 space-y-4">
        {modules.length === 0 && (
          <p className="rounded-[var(--radius-card)] border border-dashed border-line-strong px-6 py-10 text-center text-[14px] text-muted">
            No modules here yet. Add one above, then add Drive links to it.
          </p>
        )}
        {modules.map((m) => (
          <ModuleCard
            key={m.id}
            m={m}
            siblings={modules}
            onChange={(next) => setModules((ms) => ms.map((x) => (x.id === m.id ? next : x)))}
            onDeleteModule={() => setPendingDelete({ kind: "module", m })}
            onDeleteNote={(n) => setPendingDelete({ kind: "note", m, n })}
          />
        ))}
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        tone="danger"
        title={pendingDelete?.kind === "module" ? `Delete “${pendingDelete.m.name}”?` : "Delete this note?"}
        body={
          pendingDelete?.kind === "module"
            ? pendingDelete.m.notes.length
              ? `Its ${pendingDelete.m.notes.length} note${pendingDelete.m.notes.length === 1 ? "" : "s"} will be removed for the whole class.`
              : "It's empty, so nothing else is removed."
            : `“${pendingDelete?.kind === "note" ? pendingDelete.n.title : ""}” will be removed for the whole class. The Drive file itself isn't touched.`
        }
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete?.kind === "module") setModules((ms) => ms.filter((x) => x.id !== pendingDelete.m.id));
          if (pendingDelete?.kind === "note")
            setModules((ms) => ms.map((x) => (x.id === pendingDelete.m.id ? { ...x, notes: x.notes.filter((n) => n.id !== pendingDelete.n.id) } : x)));
          setPendingDelete(null);
        }}
      />
    </div>
  );
}

function ModuleCard({
  m,
  siblings,
  onChange,
  onDeleteModule,
  onDeleteNote,
}: {
  m: NoteModule;
  siblings: NoteModule[];
  onChange: (m: NoteModule) => void;
  onDeleteModule: () => void;
  onDeleteNote: (n: Note) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(m.name);
  const [nameErr, setNameErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);

  const saveName = () => {
    const r = moduleSchema.safeParse({ name });
    if (!r.success) return setNameErr(r.error.issues[0].message);
    if (siblings.some((x) => x.id !== m.id && x.name.toLowerCase() === r.data.name.toLowerCase())) return setNameErr("Another module already has this name.");
    onChange({ ...m, name: r.data.name });
    setRenaming(false);
    setNameErr(null);
  };

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        {renaming ? (
          <form onSubmit={(e) => (e.preventDefault(), saveName())} className="flex flex-1 flex-wrap items-center gap-2" noValidate>
            <Input value={name} onChange={(e) => setName(e.target.value)} aria-label="Module name" aria-invalid={!!nameErr} className="h-9 max-w-xs" autoFocus />
            <Button type="submit" size="sm">Save</Button>
            <Button size="sm" variant="ghost" onClick={() => (setRenaming(false), setName(m.name), setNameErr(null))}>Cancel</Button>
            {nameErr && <p className="w-full text-[12.5px] text-danger">{nameErr}</p>}
          </form>
        ) : (
          <>
            <h2 className="flex-1 text-[14.5px] font-semibold">{m.name}</h2>
            <span className="text-[12.5px] text-muted">{m.notes.length} note{m.notes.length === 1 ? "" : "s"}</span>
            <button type="button" onClick={() => setRenaming(true)} aria-label={`Rename ${m.name}`} title="Rename" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
              <Pencil className="size-4" />
            </button>
            <button type="button" onClick={onDeleteModule} aria-label={`Delete ${m.name}`} title="Delete module" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger">
              <Trash2 className="size-4" />
            </button>
          </>
        )}
      </header>

      <ul className="divide-y divide-line">
        {m.notes.map((n) =>
          editing === n.id ? (
            <li key={n.id} className="p-4">
              <NoteForm initial={n} onCancel={() => setEditing(null)} onSave={(v) => (onChange({ ...m, notes: m.notes.map((x) => (x.id === n.id ? { ...n, ...v } : x)) }), setEditing(null))} />
            </li>
          ) : (
            <li key={n.id} className="flex items-start gap-3 px-4 py-2.5">
              <FileText className="mt-0.5 size-[18px] shrink-0 text-accent-strong" aria-hidden />
              <div className="min-w-0 flex-1">
                <a href={n.driveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[14px] font-medium hover:text-accent-strong">
                  {n.title} <ExternalLink className="size-3.5 text-faint" aria-hidden />
                </a>
                {n.description && <p className="text-[12.5px] text-muted">{n.description}</p>}
              </div>
              <button type="button" onClick={() => setEditing(n.id)} aria-label={`Edit ${n.title}`} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
                <Pencil className="size-4" />
              </button>
              <button type="button" onClick={() => onDeleteNote(n)} aria-label={`Delete ${n.title}`} className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger">
                <Trash2 className="size-4" />
              </button>
            </li>
          ),
        )}
        <li className={cn(editing === "new" ? "p-4" : "px-4 py-2")}>
          {editing === "new" ? (
            <NoteForm onCancel={() => setEditing(null)} onSave={(v) => (onChange({ ...m, notes: [...m.notes, { id: crypto.randomUUID(), ...v }] }), setEditing(null))} />
          ) : (
            <button type="button" onClick={() => setEditing("new")} className="inline-flex h-8 items-center gap-1.5 text-[13px] font-medium text-accent-strong hover:underline">
              <Plus className="size-4" aria-hidden /> Add note
            </button>
          )}
        </li>
      </ul>
    </section>
  );
}

function NoteForm({ initial, onSave, onCancel }: { initial?: Note; onSave: (n: Omit<Note, "id">) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [driveUrl, setDriveUrl] = useState(initial?.driveUrl ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  return (
    <form
      noValidate
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const r = noteSchema.safeParse({ title, description, driveUrl });
        if (!r.success) return setErrors(fieldErrors(r.error));
        onSave({ title: r.data.title, description: r.data.description || null, driveUrl: r.data.driveUrl });
      }}
    >
      <Field label="Title" error={errors.title}>
        {(p) => <Input {...p} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} autoFocus />}
      </Field>
      <Field label="Description" optional error={errors.description}>
        {(p) => <Input {...p} value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />}
      </Field>
      <div className="sm:col-span-2">
        <Field label="Google Drive link" error={errors.driveUrl}>
          {(p) => <Input {...p} type="url" inputMode="url" value={driveUrl} onChange={(e) => setDriveUrl(e.target.value)} placeholder="https://drive.google.com/…" />}
        </Field>
      </div>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm">{initial ? "Save note" : "Add note"}</Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}
