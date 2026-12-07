"use client";

import Image from "next/image";
import { CircleCheck, ImagePlus, MessageCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { PageHeader, Section } from "@/components/ui/page-header";
import { formatRelative } from "@/lib/deadlines";
import { useAdminContactUrl } from "@/components/platform/platform-data";
import type { BugReport, BugStatus } from "@/lib/types";
import { bugSchema, checkScreenshot, fieldErrors } from "@/lib/validation/profile";
import { useHydrated, useStudentData } from "./student-data";

const TONE: Record<BugStatus, Tone> = { pending: "amber", reviewing: "blue", resolved: "green", rejected: "neutral" };
const LABEL: Record<BugStatus, string> = { pending: "Pending", reviewing: "Reviewing", resolved: "Resolved", rejected: "Closed" };

export function HelpView() {
  const hydrated = useHydrated();
  const { now, viewer, bugReports: reports, addBugReport } = useStudentData();
  const instagramUrl = useAdminContactUrl();

  return (
    <div className="mx-auto max-w-[900px]">
      <PageHeader title="Help & support" />

      <Section title="Contact admin" description="Questions about your account or class? Message the admin directly.">
        {instagramUrl ? (
          <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>
            <MessageCircle className="size-4" aria-hidden />
            Message on Instagram
          </a>
        ) : (
          <p className="text-[14px] text-muted">The admin hasn&apos;t set up a contact link yet.</p>
        )}
      </Section>

      <Section
        title="Report a bug"
        description={`Something not working? Your name, email (${viewer.email}), class and the time are attached automatically.`}
      >
        <BugForm onSubmitted={addBugReport} />
      </Section>

      <Section title="Your reports" description="Only you and the admin can see these.">
        {reports.length === 0 ? (
          <p className="text-[14px] text-muted">You haven&apos;t reported anything.</p>
        ) : (
          <ul className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
            {reports.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-start gap-3">
                  <p className="min-w-0 flex-1 text-[14px] font-medium">{r.title}</p>
                  <Badge tone={TONE[r.status]}>{LABEL[r.status]}</Badge>
                </div>
                <p className="mt-0.5 text-[12.5px] text-muted">
                  {hydrated && formatRelative(r.createdAt, now)}
                  {r.attachmentName && <> · 1 screenshot</>}
                </p>
                {r.adminNote && <p className="mt-2 rounded-md bg-surface-2 px-3 py-2 text-[13px]">Admin: {r.adminNote}</p>}
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function BugForm({ onSubmitted }: { onSubmitted: (r: BugReport) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const pick = (f: File | null) => {
    const err = checkScreenshot(f);
    setErrors((e) => ({ ...e, file: err ?? "" }));
    if (err) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  };

  if (sent)
    return (
      <div className="flex items-start gap-3 rounded-[var(--radius-card)] border border-line bg-tint-green px-4 py-4" role="status">
        <CircleCheck className="mt-0.5 size-5 text-success" aria-hidden />
        <div>
          <p className="text-[14px] font-medium">Thanks, your report was sent.</p>
          <p className="text-[13px] text-muted">You&apos;ll see its status below and get a notification when it changes.</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setSent(false)}>
            Report another
          </Button>
        </div>
      </div>
    );

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const r = bugSchema.safeParse({ title, description });
        const fileErr = checkScreenshot(file);
        if (!r.success || fileErr) {
          setErrors({ ...(r.success ? {} : fieldErrors(r.error)), ...(fileErr ? { file: fileErr } : {}) });
          return;
        }
        // Stage 3: screenshot goes to the private bug-attachments bucket, report to bug_reports, admin is notified.
        onSubmitted({
          id: crypto.randomUUID(),
          title: r.data.title,
          description: r.data.description,
          attachmentName: file?.name ?? null,
          status: "pending",
          adminNote: null,
          createdAt: new Date().toISOString(),
        });
        setTitle("");
        setDescription("");
        pick(null);
        setErrors({});
        setSent(true);
      }}
    >
      <Field label="What went wrong?" error={errors.title}>
        {(p) => <Input {...p} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Tick doesn't save on my phone" />}
      </Field>
      <Field label="Details" error={errors.description} hint="What did you do, what did you expect, and what happened instead?">
        {(p) => <Textarea {...p} value={description} maxLength={2000} rows={5} onChange={(e) => setDescription(e.target.value)} />}
      </Field>
      <Field label="Screenshot" optional error={errors.file || null} hint="PNG, JPG or WebP, up to 5 MB">
        {(p) =>
          preview && file ? (
            <div className="flex items-center gap-3 rounded-[var(--radius-ctl)] border border-line p-2">
              <Image src={preview} alt="Screenshot preview" width={64} height={64} unoptimized className="size-16 rounded object-cover" />
              <span className="min-w-0 flex-1 truncate text-[13px]">{file.name}</span>
              <button type="button" onClick={() => pick(null)} aria-label="Remove screenshot" className="inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-fg">
                <X className="size-4" />
              </button>
            </div>
          ) : (
            <label className="flex h-20 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-ctl)] border border-dashed border-line-strong text-[13px] text-muted hover:border-accent hover:text-fg">
              <ImagePlus className="size-5" aria-hidden />
              Add a screenshot
              <input
                {...p}
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                onChange={(e) => pick(e.target.files?.[0] ?? null)}
              />
            </label>
          )
        }
      </Field>
      <Button type="submit">Send report</Button>
    </form>
  );
}
