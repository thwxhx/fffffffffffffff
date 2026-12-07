"use client";

import Image from "next/image";
import { Check, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { PageHeader, Section } from "@/components/ui/page-header";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";
import { levelFor, type MemeLevel, type MemeSettings } from "@/lib/meme";
import { className } from "@/lib/class-name";
import { BRANCH_CODE, checkCollegeEmail, parseAdmissionNo, type AdmissionConfig } from "@/lib/admission";
import type { AppSettings } from "@/lib/types";
import { useAdminData } from "./admin-data";

export function SettingsView() {
  return (
    <div className="mx-auto max-w-[960px]">
      <PageHeader title="Settings" description="Changes apply to everyone straight away. No redeploy needed." showOnMobile />
      <nav aria-label="Settings sections" className="mb-6 flex flex-wrap gap-1.5 text-[13px]">
        {[["#general", "Registration & admission"], ["#avatars", "Class rep avatars"], ["#memes", "Meme status"]].map(([h, l]) => (
          <a key={h} href={h} className="rounded-full border border-line px-3 py-1.5 font-medium hover:bg-surface-2">{l}</a>
        ))}
      </nav>
      <General />
      <Avatars />
      <Memes />
    </div>
  );
}

/* ---------------- Registration, admission numbers & contact ---------------- */

function General() {
  const { settings, saveSettings, students } = useAdminData();
  const [s, setS] = useState<AppSettings>(settings);
  const [prefixes, setPrefixes] = useState(settings.admission.prefixes.join(", "));
  const [newBranch, setNewBranch] = useState({ code: "", name: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [testEmail, setTestEmail] = useState("student@mace.ac.in");
  const [testAdm, setTestAdm] = useState("b26co152");
  const touch = () => setSaved(false);
  const set = <K extends keyof AppSettings>(k: K, v: AppSettings[K]) => (setS((x) => ({ ...x, [k]: v })), touch());
  const setAdm = (patch: Partial<AdmissionConfig>) => (setS((x) => ({ ...x, admission: { ...x.admission, ...patch } })), touch());

  const liveAdmission: AdmissionConfig = { ...s.admission, prefixes: parsePrefixes(prefixes) };
  const emailResult = checkCollegeEmail(testEmail, s.emailDomain.trim() || "invalid");
  const admResult = parseAdmissionNo(testAdm, liveAdmission);
  const usage = (code: string) => students.filter((st) => st.admissionNo?.match(/^[a-z]+\d{2}([a-z]+)\d+$/)?.[1] === code).length;

  const addBranch = () => {
    const code = newBranch.code.trim().toLowerCase();
    const name = newBranch.name.trim();
    if (!BRANCH_CODE.test(code)) return setErrors((e) => ({ ...e, branch: "Branch codes are 2–4 letters, e.g. CO." }));
    if (s.admission.branches.some((b) => b.code === code)) return setErrors((e) => ({ ...e, branch: `${code.toUpperCase()} already exists.` }));
    if (name.length < 3) return setErrors((e) => ({ ...e, branch: "Enter the department name." }));
    setAdm({ branches: [...s.admission.branches, { code, name, active: true }] });
    setNewBranch({ code: "", name: "" });
    setErrors((e) => ({ ...e, branch: "" }));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(s.emailDomain.trim())) errs.emailDomain = "Enter a domain like mace.ac.in";
    const px = parsePrefixes(prefixes);
    if (!px.length || px.some((p) => !/^[a-z]{1,3}$/.test(p))) errs.prefixes = "Use 1–3 letters per prefix, separated by commas, e.g. b, l";
    const { serialMin: lo, serialMax: hi } = s.admission;
    if (!(lo >= 1 && hi <= 8 && lo <= hi)) errs.serial = "Digits must be between 1 and 8, with the minimum ≤ maximum.";
    if (!s.admission.branches.some((b) => b.active)) errs.branch = "Keep at least one active branch.";
    if (s.adminInstagram && !/^@?[A-Za-z0-9._]{1,30}$/.test(s.adminInstagram.trim())) errs.adminInstagram = "Instagram usernames use letters, numbers, dots and underscores.";
    if (Object.values(errs).some(Boolean)) return setErrors(errs);
    // Stage 3: saved to app_settings + branches; the sign-up server action and auth hook read them.
    saveSettings({ ...s, emailDomain: s.emailDomain.trim().toLowerCase(), adminInstagram: s.adminInstagram.trim().replace(/^@/, ""), admission: { ...s.admission, prefixes: px } });
    setErrors({});
    setSaved(true);
  };

  return (
    <form id="general" noValidate onSubmit={save} className="scroll-mt-24">
      <Section title="Registration" description="Who can sign up, and whether you approve each account first.">
        <div className="space-y-5">
          <label className="flex items-start gap-3">
            <Switch checked={s.requireApproval} onChange={(v) => set("requireApproval", v)} label="Approve new registrations" />
            <span className="text-[14px]">
              Approve new registrations
              <span className="block text-[13px] text-muted">New students wait on a “waiting for approval” screen until you approve them.</span>
            </span>
          </label>
          <Field label="College email domain" error={errors.emailDomain} hint={!errors.emailDomain ? `Any username is allowed, as long as the email ends in @${s.emailDomain || "…"}.` : undefined}>
            {(p) => <Input {...p} value={s.emailDomain} onChange={(e) => set("emailDomain", e.target.value)} className="max-w-xs" />}
          </Field>
          <Checker label="Try an email" value={testEmail} onChange={setTestEmail} ok={!emailResult} message={emailResult} />
        </div>
      </Section>

      <Section
        title="Admission numbers"
        description="Stored separately from the email and the roll number. Optional at sign-up, but checked against these rules when given, e.g. b26co152 = prefix b · year 2026 · branch CO · number 152."
      >
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
            <Field label="Allowed prefixes" error={errors.prefixes} hint={!errors.prefixes ? "Comma-separated, e.g. b, l" : undefined}>
              {(p) => <Input {...p} value={prefixes} onChange={(e) => (setPrefixes(e.target.value), touch())} className="max-w-xs" />}
            </Field>
            <div>
              <p className="mb-1.5 text-[13px] font-medium">Digits after branch code</p>
              <div className="flex items-center gap-2 text-[14px]">
                <Input aria-label="Minimum digits" inputMode="numeric" value={String(s.admission.serialMin)} onChange={(e) => setAdm({ serialMin: Number(e.target.value.replace(/\D/g, "")) })} className="w-16" />
                to
                <Input aria-label="Maximum digits" inputMode="numeric" value={String(s.admission.serialMax)} onChange={(e) => setAdm({ serialMax: Number(e.target.value.replace(/\D/g, "")) })} className="w-16" />
              </div>
              {errors.serial && <p className="mt-1.5 text-[12.5px] text-danger">{errors.serial}</p>}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-medium">Branch codes</p>
            <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
              {s.admission.branches.map((b) => {
                const used = usage(b.code);
                return (
                  <li key={b.code} className="flex items-center gap-3 px-3 py-2">
                    <span className="tnum w-12 shrink-0 font-mono text-[13px] font-semibold uppercase">{b.code}</span>
                    <Input
                      aria-label={`Department for ${b.code.toUpperCase()}`}
                      value={b.name}
                      onChange={(e) => setAdm({ branches: s.admission.branches.map((x) => (x.code === b.code ? { ...x, name: e.target.value } : x)) })}
                      className="h-9 min-w-0 flex-1"
                    />
                    <Switch checked={b.active} onChange={(v) => setAdm({ branches: s.admission.branches.map((x) => (x.code === b.code ? { ...x, active: v } : x)) })} label={`${b.code.toUpperCase()} accepted for new sign-ups`} />
                    <button
                      type="button"
                      disabled={used > 0}
                      title={used ? `${used} student${used === 1 ? "" : "s"} use this code. Switch it off instead.` : "Remove"}
                      aria-label={`Remove branch ${b.code.toUpperCase()}`}
                      onClick={() => setAdm({ branches: s.admission.branches.filter((x) => x.code !== b.code) })}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger disabled:pointer-events-none disabled:opacity-30"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                );
              })}
              <li className="flex flex-wrap items-center gap-2 px-3 py-2">
                <Input aria-label="New branch code" placeholder="Code" value={newBranch.code} maxLength={4} onChange={(e) => setNewBranch((n) => ({ ...n, code: e.target.value.replace(/[^a-z]/gi, "").toUpperCase() }))} className="h-9 w-20 font-mono uppercase" />
                <Input aria-label="New branch department" placeholder="Department name" value={newBranch.name} onChange={(e) => setNewBranch((n) => ({ ...n, name: e.target.value }))} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addBranch())} className="h-9 min-w-0 flex-1" />
                <Button size="sm" variant="secondary" onClick={addBranch}>
                  <Plus className="size-3.5" aria-hidden /> Add branch
                </Button>
              </li>
            </ul>
            {errors.branch && <p className="mt-1.5 text-[12.5px] text-danger">{errors.branch}</p>}
            <p className="mt-1.5 text-[12.5px] text-muted">The switch controls whether a code is accepted at sign-up. Codes already used by students can be switched off but not removed.</p>
          </div>

          <Checker
            label="Try an admission number"
            value={testAdm}
            onChange={setTestAdm}
            ok={admResult.ok}
            message={admResult.ok ? `${admResult.data.year} · ${admResult.data.branch.name}` : admResult.error}
          />
        </div>
      </Section>

      <Section title="Contact" description="Contact Admin in students' Help page opens your Instagram DMs.">
        <Field label="Instagram username" optional error={errors.adminInstagram} hint={s.adminInstagram && !errors.adminInstagram ? `Opens https://ig.me/m/${s.adminInstagram.replace(/^@/, "")}` : "Leave empty to hide the button."}>
          {(p) => <Input {...p} value={s.adminInstagram} onChange={(e) => set("adminInstagram", e.target.value)} placeholder="yourusername" className="max-w-xs" />}
        </Field>
        <div className="mt-5 flex items-center gap-3">
          <Button type="submit">Save settings</Button>
          {saved && <span className="text-[13px] text-success" role="status">Saved</span>}
        </div>
      </Section>
    </form>
  );
}

const parsePrefixes = (raw: string) => [...new Set(raw.split(",").map((p) => p.trim().toLowerCase()).filter(Boolean))];

function Checker({ label, value, onChange, ok, message }: { label: string; value: string; onChange: (v: string) => void; ok: boolean; message: string | null }) {
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium">{label}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Input value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} className="w-64 max-w-full" />
        <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium", ok ? "text-success" : "text-danger")} role="status">
          {ok ? <Check className="size-4" aria-hidden /> : <X className="size-4" aria-hidden />}
          {ok ? (message ? `Allowed · ${message}` : "Allowed") : message}
        </span>
      </div>
    </div>
  );
}

/* ---------------- CR avatars ---------------- */

/** True if any pixel is at least partly transparent. */
async function hasTransparency(dataUrl: string) {
  const img = document.createElement("img");
  img.src = dataUrl;
  await img.decode();
  const c = document.createElement("canvas");
  const scale = Math.min(1, 256 / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}

const readFile = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(f);
  });

function Avatars() {
  const { batches, grants, studentById, avatars, setAvatar } = useAdminData();
  return (
    <div id="avatars" className="scroll-mt-24">
      <Section
        title="Class rep avatars"
        description="A small transparent PNG that floats beside the bell when this CR sends a notification. Only you can upload these; CR profile photos are never used."
      >
        <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
          {grants.length === 0 && <li className="px-4 py-3 text-[13.5px] text-muted">No class reps yet.</li>}
          {batches.flatMap((b) =>
            grants
              .filter((g) => g.batchId === b.id)
              .map((g) => (
                <AvatarRow
                  key={g.id}
                  name={studentById(g.userId)?.fullName ?? "Unknown"}
                  cls={className(b)}
                  current={avatars.find((a) => a.grantId === g.id) ?? null}
                  onSave={(dataUrl, fileName) => setAvatar(g.id, { grantId: g.id, dataUrl, fileName, updatedAt: new Date().toISOString() })}
                  onRemove={() => setAvatar(g.id, null)}
                />
              )),
          )}
        </ul>
      </Section>
    </div>
  );
}

function AvatarRow({ name, cls, current, onSave, onRemove }: { name: string; cls: string; current: { dataUrl: string } | null; onSave: (d: string, n: string) => void; onRemove: () => void }) {
  const [pending, setPending] = useState<{ dataUrl: string; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const shown = pending?.dataUrl ?? current?.dataUrl ?? null;

  const pick = async (f: File | undefined) => {
    if (ref.current) ref.current.value = "";
    if (!f) return;
    if (f.type !== "image/png") return setErr("Use a PNG file.");
    if (f.size > 1024 * 1024) return setErr("Keep it under 1 MB.");
    const dataUrl = await readFile(f);
    if (!(await hasTransparency(dataUrl))) return setErr("This PNG has no transparent background. Remove the background first.");
    setErr(null);
    setPending({ dataUrl, name: f.name });
  };

  return (
    <li className="flex flex-wrap items-center gap-4 px-4 py-3">
      {/* Preview on both theme backgrounds */}
      <div className="flex overflow-hidden rounded-md border border-line" aria-hidden={!shown}>
        {["bg-white", "bg-[#151716]"].map((bg) => (
          <div key={bg} className={cn("flex size-12 items-center justify-center", bg)}>
            {shown ? <Image src={shown} alt={`${name}'s avatar`} width={36} height={36} unoptimized className="size-9 object-contain" /> : <span className="text-[11px] text-faint">—</span>}
          </div>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-medium">{name}</p>
        <p className="text-[12.5px] text-muted">{cls} · {pending ? "Preview, not saved" : current ? "Avatar set" : "No avatar (normal notifications)"}</p>
        {err && <p className="mt-1 text-[12.5px] text-danger">{err}</p>}
      </div>
      <div className="flex gap-2">
        {pending ? (
          <>
            <Button size="sm" onClick={() => (onSave(pending.dataUrl, pending.name), setPending(null))}>Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
          </>
        ) : (
          <>
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-ctl)] border border-line-strong bg-surface px-3 text-[13px] font-medium hover:bg-surface-2">
              <ImagePlus className="size-3.5" aria-hidden /> {current ? "Replace" : "Upload PNG"}
              <input ref={ref} type="file" accept="image/png" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
            {current && (
              <Button size="sm" variant="ghost" onClick={onRemove} aria-label={`Remove ${name}'s avatar`}>
                <Trash2 className="size-3.5" aria-hidden />
              </Button>
            )}
          </>
        )}
      </div>
    </li>
  );
}

/* ---------------- Meme status ---------------- */

interface Row {
  id: string;
  min: string;
  max: string;
  label: string;
  imageUrl: string | null;
  isDefault: boolean;
}

function validateLevels(rows: Row[]): Record<string, string> {
  const errs: Record<string, string> = {};
  const parsed = rows.map((r) => ({ ...r, lo: Number(r.min), hi: r.max === "" ? Infinity : Number(r.max) }));
  for (const r of parsed) {
    if (!r.label.trim()) errs[r.id] = "Give this level a label.";
    else if (r.min === "" || !Number.isInteger(r.lo) || r.lo < 0) errs[r.id] = "“From” must be a whole number, 0 or more.";
    else if (r.hi !== Infinity && (!Number.isInteger(r.hi) || r.hi < r.lo)) errs[r.id] = "“To” must be empty or at least “From”.";
  }
  const sorted = [...parsed].sort((a, b) => a.lo - b.lo);
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i].lo <= sorted[i - 1].hi && !errs[sorted[i].id]) errs[sorted[i].id] = `Overlaps with “${sorted[i - 1].label || "another level"}”.`;
  return errs;
}

function Memes() {
  const { memeLevels, memeSettings, saveMeme } = useAdminData();
  const [rows, setRows] = useState<Row[]>(() =>
    memeLevels.map((l) => ({ id: l.id, min: String(l.minPending), max: l.maxPending === null ? "" : String(l.maxPending), label: l.label, imageUrl: l.imageUrl, isDefault: !!l.isDefault })),
  );
  const [ms, setMs] = useState<MemeSettings>(memeSettings);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [tryCount, setTryCount] = useState("3");
  const touch = () => setSaved(false);
  const upd = (id: string, patch: Partial<Row>) => (setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r))), touch());

  const asLevels = (): MemeLevel[] =>
    rows.map((r) => ({ id: r.id, minPending: Number(r.min), maxPending: r.max === "" ? null : Number(r.max), label: r.label.trim(), imageUrl: r.imageUrl, isDefault: r.isDefault }));
  const previewLevel = levelFor(asLevels(), Number(tryCount) || 0);

  const pickImage = async (id: string, f: File | undefined) => {
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(f.type)) return setErrors((e) => ({ ...e, [id]: "Use PNG, JPG, WebP or GIF." }));
    if (f.size > 2 * 1024 * 1024) return setErrors((e) => ({ ...e, [id]: "Keep images under 2 MB." }));
    setErrors((e) => ({ ...e, [id]: "" }));
    upd(id, { imageUrl: await readFile(f) });
  };

  return (
    <form
      id="memes"
      noValidate
      className="scroll-mt-24"
      onSubmit={(e) => {
        e.preventDefault();
        const errs = validateLevels(rows);
        const t = ms.autoThreshold, w = ms.autoWindowHours;
        const fe = !Number.isInteger(t) || t < 1 ? "Automatic threshold must be 1 or more." : !Number.isInteger(w) || w < 1 || w > 168 ? "Deadline window must be 1–168 hours." : null;
        setErrors(errs);
        setFormErr(fe);
        if (Object.keys(errs).length || fe) return;
        saveMeme(asLevels(), ms);
        setSaved(true);
      }}
    >
      <Section title="Meme status" description="“How cooked are you?” on the student dashboard. Uses only each student's own count; nobody sees anyone else's.">
        <div className="space-y-6">
          <label className="flex items-start gap-3">
            <Switch checked={ms.enabled} onChange={(v) => (setMs((m) => ({ ...m, enabled: v })), touch())} label="Show meme status" />
            <span className="text-[14px]">Show the feature<span className="block text-[13px] text-muted">When off, the dashboard poster shows without the button.</span></span>
          </label>

          <fieldset className={cn("space-y-3 rounded-[var(--radius-card)] border border-line p-4", !ms.enabled && "opacity-50")} disabled={!ms.enabled}>
            <legend className="px-1 text-[13px] font-semibold">Automatic reveal</legend>
            <label className="flex items-center gap-3">
              <Switch checked={ms.autoEnabled} onChange={(v) => (setMs((m) => ({ ...m, autoEnabled: v })), touch())} label="Reveal automatically" />
              <span className="text-[14px]">Open it automatically for heavy workloads</span>
            </label>
            <p className="flex flex-wrap items-center gap-2 text-[14px]">
              When a student has
              <Input aria-label="Pending assignments needed" inputMode="numeric" value={String(ms.autoThreshold)} onChange={(e) => (setMs((m) => ({ ...m, autoThreshold: Number(e.target.value.replace(/\D/g, "")) })), touch())} className="w-16" />
              or more pending assignments due within
              <Input aria-label="Deadline window in hours" inputMode="numeric" value={String(ms.autoWindowHours)} onChange={(e) => (setMs((m) => ({ ...m, autoWindowHours: Number(e.target.value.replace(/\D/g, "")) })), touch())} className="w-16" />
              hours.
            </p>
            <p className="text-[12.5px] text-muted">Overdue work doesn&apos;t count towards this; the manual button counts all pending work.</p>
          </fieldset>

          <div>
            <p className="mb-2 text-[13px] font-semibold">Levels</p>
            <div className="hidden grid-cols-[64px_64px_minmax(0,1fr)_120px_70px_32px] gap-2 px-1 pb-1.5 text-[12px] text-muted sm:grid">
              <span>From</span><span>To</span><span>Label</span><span>Image</span><span>Default</span><span />
            </div>
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.id}>
                  <div className="grid grid-cols-[56px_56px_minmax(0,1fr)_32px] items-center gap-2 sm:grid-cols-[64px_64px_minmax(0,1fr)_120px_70px_32px] [&>*]:row-start-1 sm:[&>*]:row-start-auto">
                    <Input aria-label="From pending count" inputMode="numeric" value={r.min} onChange={(e) => upd(r.id, { min: e.target.value.replace(/\D/g, "") })} />
                    <Input aria-label="To pending count (empty means and above)" inputMode="numeric" placeholder="+" value={r.max} onChange={(e) => upd(r.id, { max: e.target.value.replace(/\D/g, "") })} />
                    <Input aria-label="Level label" value={r.label} maxLength={40} onChange={(e) => upd(r.id, { label: e.target.value })} />
                    <div className="col-span-2 col-start-1 !row-start-2 flex items-center gap-2 sm:col-span-1 sm:col-start-auto sm:!row-start-auto">
                      {r.imageUrl ? (
                        <>
                          <Image src={r.imageUrl} alt={r.label} width={36} height={36} unoptimized className="size-9 rounded border border-line object-cover" />
                          <button type="button" onClick={() => upd(r.id, { imageUrl: null })} className="text-[12px] text-muted hover:text-danger">Remove</button>
                        </>
                      ) : (
                        <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-[var(--radius-ctl)] border border-dashed border-line-strong px-2.5 text-[12.5px] text-muted hover:border-accent hover:text-fg">
                          <ImagePlus className="size-3.5" aria-hidden /> Image
                          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => pickImage(r.id, e.target.files?.[0])} />
                        </label>
                      )}
                    </div>
                    <label className="col-start-3 !row-start-2 flex items-center gap-1.5 text-[12.5px] text-muted sm:col-start-auto sm:!row-start-auto sm:justify-center">
                      <input type="radio" name="meme-default" checked={r.isDefault} onChange={() => (setRows((rs) => rs.map((x) => ({ ...x, isDefault: x.id === r.id }))), touch())} className="accent-[var(--accent)]" />
                      <span className="sm:sr-only">Default</span>
                    </label>
                    <button type="button" aria-label={`Delete level ${r.label}`} onClick={() => (setRows((rs) => rs.filter((x) => x.id !== r.id)), touch())} className="col-start-4 inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-tint-red hover:text-danger sm:col-start-auto">
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  {errors[r.id] && <p className="mt-1 text-[12.5px] text-danger">{errors[r.id]}</p>}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => (setRows((rs) => [...rs, { id: crypto.randomUUID(), min: "", max: "", label: "", imageUrl: null, isDefault: false }]), touch())} className="mt-2 inline-flex h-8 items-center gap-1.5 text-[13px] font-medium text-accent-strong hover:underline">
              <Plus className="size-4" aria-hidden /> Add level
            </button>
            <p className="mt-1 text-[12.5px] text-muted">Leave “To” empty for “and above”. The default level is used for counts no level covers. Levels without an image show a plain text status.</p>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-[var(--radius-card)] bg-surface-2 p-4">
            <label className="flex items-center gap-2 text-[14px]">
              Preview for
              <Input aria-label="Pending count to preview" inputMode="numeric" value={tryCount} onChange={(e) => setTryCount(e.target.value.replace(/\D/g, ""))} className="w-16" />
              pending
            </label>
            <div className="flex items-center gap-3">
              {previewLevel?.imageUrl && <Image src={previewLevel.imageUrl} alt="" width={48} height={48} unoptimized className="size-12 rounded border border-line object-cover" />}
              <span className="text-[14px] font-medium">{previewLevel?.label || "No level matches"}</span>
            </div>
          </div>

          {formErr && <p className="text-[13px] text-danger">{formErr}</p>}
          <div className="flex items-center gap-3">
            <Button type="submit">Save meme settings</Button>
            {saved && <span className="text-[13px] text-success" role="status">Saved</span>}
          </div>
        </div>
      </Section>
    </form>
  );
}
