"use client";

import { ArrowLeft, ChevronRight, ExternalLink, FileText, FolderOpen, Search } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import type { Note, NoteModule, SubjectNotes } from "@/lib/types";
import { useStudentData } from "./student-data";
import { isDriveUrl } from "@/lib/url";

/** Notes for the student's current semester, from the shared store (Stage 3: RLS-filtered query). */
export function StudentNotes() {
  const { subjects, notes, viewer } = useStudentData();
  const list: SubjectNotes[] = subjects.map((subject) => ({ subject, modules: notes.bySubject[subject.id] ?? [] }));
  return <NotesView subjects={list} extra={notes.extra} className={viewer.className} />;
}

const count = (mods: NoteModule[]) => mods.reduce((n, m) => n + m.notes.length, 0);

export function NotesView({ subjects, extra, className }: { subjects: SubjectNotes[]; extra: NoteModule[]; className: string }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  // Desktop always shows a subject; phones show the list until one is tapped.
  const selected = subjects.find((s) => s.subject.id === selectedId) ?? null;
  const shown = selected ?? subjects[0] ?? null;

  const query = q.trim().toLowerCase();
  const filterMods = (mods: NoteModule[]) =>
    query
      ? mods
          .map((m) => ({ ...m, notes: m.notes.filter((n) => `${n.title} ${n.description ?? ""} ${m.name}`.toLowerCase().includes(query)) }))
          .filter((m) => m.notes.length)
      : mods;

  return (
    <div className="mx-auto max-w-[1180px]">
      <PageHeader title="Notes" description={`Study material shared by your CR for ${className}.`} />

      <div className="relative mb-5 max-w-xl">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-[18px] -translate-y-1/2 text-faint" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search notes"
          aria-label="Search notes"
          className="h-10 w-full rounded-[var(--radius-ctl)] border border-line-strong bg-input pr-3 pl-10 text-[14px] outline-none placeholder:text-faint hover:border-faint focus:border-accent focus:ring-3 focus:ring-accent/15"
        />
      </div>

      {subjects.length === 0 ? (
        <p className="py-12 text-center text-[14px] text-muted">No subjects have been set up for your class yet.</p>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-[260px_minmax(0,1fr)] md:gap-8">
          {/* Subject list */}
          <nav aria-label="Subjects" className={cn(selected && "max-md:hidden")}>
            <p className="mb-2 px-1 text-[12px] font-semibold tracking-[0.05em] text-faint uppercase">Subjects</p>
            <ul className="overflow-hidden rounded-[var(--radius-card)] border border-line md:rounded-none md:border-0">
              {subjects.map((s) => {
                const n = count(filterMods(s.modules));
                const active = shown?.subject.id === s.subject.id;
                return (
                  <li key={s.subject.id} className="border-b border-line last:border-b-0 md:border-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(s.subject.id)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 px-4 py-3 text-left md:rounded-[10px] md:px-3 md:py-2.5",
                        active ? "md:bg-accent-soft" : "hover:bg-surface-2",
                      )}
                    >
                      <FolderOpen className={cn("size-[18px] shrink-0", active ? "md:text-accent-strong" : "text-muted")} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[14px]", active && "md:font-semibold")}>{s.subject.name}</span>
                        <span className="block text-[12px] text-muted">
                          {s.subject.code} · {n} {n === 1 ? "note" : "notes"}
                        </span>
                      </span>
                      <ChevronRight className="size-4 text-faint md:hidden" aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Selected subject */}
          {shown && (
            <section className={cn("min-w-0", !selected && "max-md:hidden")} aria-label={shown.subject.name}>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg md:hidden"
              >
                <ArrowLeft className="size-4" aria-hidden />
                All subjects
              </button>
              <h2 className="text-[17px] font-semibold">{shown.subject.name}</h2>
              <p className="text-[13px] text-muted">{shown.subject.code}</p>
              <Modules modules={filterMods(shown.modules)} empty={query ? "No notes match your search." : "Your CR hasn't added notes for this subject yet."} />
            </section>
          )}
        </div>
      )}

      {/* Extra Notes: not tied to a subject */}
      <section className="mt-10 border-t border-line pt-6" aria-labelledby="extra-notes">
        <h2 id="extra-notes" className="text-[17px] font-semibold">Extra notes</h2>
        <p className="text-[13px] text-muted">General material, references and useful links.</p>
        <Modules modules={filterMods(extra)} empty={query ? "No extra notes match your search." : "Nothing here yet."} />
      </section>
    </div>
  );
}

function Modules({ modules, empty }: { modules: NoteModule[]; empty: string }) {
  if (!modules.some((m) => m.notes.length)) return <p className="mt-4 text-[14px] text-muted">{empty}</p>;
  return (
    <div className="mt-4 space-y-6">
      {modules
        .filter((m) => m.notes.length)
        .map((m) => (
          <div key={m.id}>
            <h3 className="mb-1 text-[12.5px] font-semibold tracking-[0.04em] text-muted uppercase">{m.name}</h3>
            <ul className="divide-y divide-line border-y border-line">
              {m.notes.map((n) => (
                <NoteRow key={n.id} note={n} />
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}

function NoteRow({ note }: { note: Note }) {
  // Only Google Drive / Docs links are opened; anything else is shown as unavailable.
  const ok = isDriveUrl(note.driveUrl);
  const body = (
    <>
      <FileText className="mt-0.5 size-[18px] shrink-0 text-accent-strong" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-medium group-hover:text-accent-strong">{note.title}</span>
        {note.description && <span className="block text-[12.5px] text-muted">{note.description}</span>}
        {!ok && <span className="block text-[12.5px] text-danger">Link unavailable</span>}
      </span>
      {ok && (
        <span className="inline-flex shrink-0 items-center gap-1 text-[12.5px] text-muted">
          <span className="max-sm:hidden">Google Drive</span>
          <ExternalLink className="size-3.5" aria-hidden />
        </span>
      )}
    </>
  );
  return (
    <li>
      {ok ? (
        <a href={note.driveUrl} target="_blank" rel="noopener noreferrer" className="group flex items-start gap-3 px-1 py-3 hover:bg-surface-2">
          {body}
        </a>
      ) : (
        <div className="flex items-start gap-3 px-1 py-3 opacity-70">{body}</div>
      )}
    </li>
  );
}
