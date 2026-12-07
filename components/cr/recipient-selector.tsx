"use client";

import { Check, ChevronDown, Plus, Search, Users, UserCheck, X } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { cn } from "@/lib/cn";
import {
  addStudent,
  mergeRanges,
  parseRange,
  rangeLabel,
  removeStudent,
  resolveSelection,
  type Selection,
} from "@/lib/recipients";
import type { Audience, RosterStudent } from "@/lib/types";

/**
 * "Assign to" picker shared by targeted assignments and notifications.
 * Entire class by default; or any mix of individual students and roll-number ranges.
 */
export function RecipientSelector({
  roster,
  audience,
  onAudienceChange,
  selection,
  onSelectionChange,
  error,
  noun = "students",
  legend = "Assign to",
}: {
  roster: RosterStudent[];
  audience: Audience;
  onAudienceChange: (a: Audience) => void;
  selection: Selection;
  onSelectionChange: (s: Selection) => void;
  error?: string | null;
  noun?: string;
  legend?: string;
}) {
  const name = useId();
  const selected = useMemo(() => resolveSelection(selection, roster), [selection, roster]);

  return (
    <fieldset>
      <legend className="mb-2 text-[13px] font-medium">{legend}</legend>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(
          [
            { v: "class", label: "Entire class", sub: `All ${roster.length} ${noun}`, icon: Users },
            { v: "selected", label: "Selected students", sub: "Pick by name or roll number", icon: UserCheck },
          ] as const
        ).map((o) => (
          <label
            key={o.v}
            className={cn(
              "flex cursor-pointer items-center gap-3 rounded-[var(--radius-card)] border px-4 py-3 transition-colors",
              audience === o.v ? "border-accent bg-accent-wash" : "border-line-strong hover:border-faint",
            )}
          >
            <input
              type="radio"
              name={name}
              value={o.v}
              checked={audience === o.v}
              onChange={() => onAudienceChange(o.v)}
              className="size-4 accent-[var(--accent)]"
            />
            <o.icon className={cn("size-5", audience === o.v ? "text-accent-strong" : "text-muted")} aria-hidden />
            <span>
              <span className="block text-[14px] font-medium">{o.label}</span>
              <span className="block text-[12.5px] text-muted">{o.sub}</span>
            </span>
          </label>
        ))}
      </div>

      {audience === "selected" && (
        <div className="mt-3 space-y-4 rounded-[var(--radius-card)] border border-line bg-surface-2 p-4">
          <RangeAdder selection={selection} onChange={onSelectionChange} />
          <StudentSearch roster={roster} selectedIds={new Set(selected.map((s) => s.id))} onAdd={(id) => onSelectionChange(addStudent(selection, id))} />
          <SelectedList
            selected={selected}
            onRemove={(id) => onSelectionChange(removeStudent(selection, id, roster))}
            onClear={() => onSelectionChange({ individuals: [], ranges: [], excluded: [] })}
          />
          {error && <p className="text-[12.5px] text-danger">{error}</p>}
        </div>
      )}
    </fieldset>
  );
}

function RangeAdder({ selection, onChange }: { selection: Selection; onChange: (s: Selection) => void }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const add = () => {
    const r = parseRange(from, to);
    if (typeof r === "string") return setErr(r);
    // A new range brings back anyone in it who'd been removed by hand.
    onChange({ ...selection, ranges: mergeRanges([...selection.ranges, r]), excluded: [] });
    setFrom("");
    setTo("");
    setErr(null);
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium">Roll number ranges</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-20 shrink-0">
        <Input
          aria-label="From roll number"
          placeholder="From"
          inputMode="numeric"
          value={from}
          onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
        />
        </div>
        <span className="text-muted">to</span>
        <div className="w-20 shrink-0">
        <Input
          aria-label="To roll number"
          placeholder="To"
          inputMode="numeric"
          value={to}
          onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
        />
        </div>
        <Button variant="secondary" onClick={add}>
          <Plus className="size-4" aria-hidden />
          Add range
        </Button>
      </div>
      {err && <p className="mt-1.5 text-[12.5px] text-danger">{err}</p>}
      {selection.ranges.length > 0 && (
        <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Ranges">
          {selection.ranges.map((r) => (
            <li key={`${r.from}-${r.to}`} className="inline-flex h-7 items-center gap-1 rounded-full border border-line-strong bg-surface pr-1 pl-3 text-[12.5px] font-medium">
              Rolls {rangeLabel(r)}
              <button
                type="button"
                aria-label={`Remove range ${rangeLabel(r)}`}
                onClick={() => onChange({ ...selection, ranges: selection.ranges.filter((x) => x !== r) })}
                className="inline-flex size-5 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StudentSearch({ roster, selectedIds, onAdd }: { roster: RosterStudent[]; selectedIds: Set<string>; onAdd: (id: string) => void }) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const results = term
    ? roster.filter((s) => s.fullName.toLowerCase().includes(term) || String(s.rollNo) === term || String(s.rollNo).startsWith(term)).slice(0, 8)
    : [];
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium">Individual students</p>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or roll number" aria-label="Search students" className="pl-9" />
      </div>
      {term && (
        <ul className="mt-1.5 overflow-hidden rounded-[var(--radius-ctl)] border border-line bg-surface">
          {results.length === 0 && <li className="px-3 py-2.5 text-[13px] text-muted">No student matches “{q.trim()}”.</li>}
          {results.map((s) => {
            const added = selectedIds.has(s.id);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={added}
                  onClick={() => onAdd(s.id)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left text-[13.5px] hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <span className="tnum w-7 text-muted">{s.rollNo}</span>
                  <span className="flex-1 truncate">{s.fullName}</span>
                  {added ? (
                    <span className="inline-flex items-center gap-1 text-[12px] text-success">
                      <Check className="size-3.5" /> Added
                    </span>
                  ) : (
                    <Plus className="size-4 text-muted" aria-label="Add" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SelectedList({ selected, onRemove, onClear }: { selected: RosterStudent[]; onRemove: (id: string) => void; onClear: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-line pt-3">
      <div className="flex items-center gap-3">
        <p className="text-[14px]" aria-live="polite">
          <span className="tnum font-semibold">{selected.length}</span> student{selected.length === 1 ? "" : "s"} selected
        </p>
        {selected.length > 0 && (
          <>
            <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="ml-auto inline-flex items-center gap-1 text-[13px] font-medium text-accent-strong hover:underline">
              {open ? "Hide list" : "Review list"}
              <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
            </button>
            <button type="button" onClick={onClear} className="text-[13px] text-muted hover:text-fg">
              Clear
            </button>
          </>
        )}
      </div>
      {open && selected.length > 0 && (
        <ul className="mt-2 max-h-72 divide-y divide-line overflow-y-auto rounded-[var(--radius-ctl)] border border-line bg-surface">
          {selected.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-1.5 text-[13.5px]">
              <span className="tnum w-7 text-muted">{s.rollNo}</span>
              <span className="flex-1 truncate">{s.fullName}</span>
              <button type="button" onClick={() => onRemove(s.id)} aria-label={`Remove ${s.fullName}`} className="inline-flex size-7 items-center justify-center rounded text-muted hover:bg-surface-2 hover:text-danger">
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
