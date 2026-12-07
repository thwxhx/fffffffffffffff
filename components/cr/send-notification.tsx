"use client";

import { CircleCheck, Send, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PriorityBadge } from "@/components/dashboard/assignment-list";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/deadlines";
import { EMPTY_SELECTION, resolveSelection, type Selection } from "@/lib/recipients";
import { PRIORITY_LABEL, type Audience, type Priority } from "@/lib/types";
import { fieldErrors } from "@/lib/validation/profile";
import { z } from "zod";
import { useCrData } from "./cr-data";
import { RecipientSelector } from "./recipient-selector";

const schema = z.object({
  title: z.string().trim().min(3, "Add a short title (3+ characters).").max(120, "Keep the title under 120 characters."),
  body: z.string().trim().min(1, "Write a message.").max(1000, "Keep the message under 1000 characters."),
});

/**
 * Notifications and reminders. Each recipient gets their own copy with its own
 * read state. Sending never changes anyone's completion status.
 * Opened from "Remind N pending" (?assignment=) or a student row (?student=) it comes pre-filled.
 */
export function SendNotification({ assignmentId, studentId }: { assignmentId?: string; studentId?: string }) {
  const { now, viewer } = useStudentData();
  const { roster, assignments, subjects, sent, sendNotification, term } = useCrData();

  const prefill = useMemo(() => {
    const a = assignments.find((x) => x.id === assignmentId);
    if (a) {
      const eligible = a.audience === "class" ? roster : roster.filter((s) => a.recipientIds.includes(s.id));
      const pending = eligible.filter((s) => !a.completions[s.id]).map((s) => s.id);
      const subject = subjects.find((s) => s.id === a.subjectId)?.name ?? "";
      const past = new Date(a.dueAt) < now;
      return {
        title: `Reminder: ${a.title}`,
        body: past
          ? `Your ${subject} work “${a.title}” is overdue. Please complete it as soon as possible.`
          : `Your ${subject} work “${a.title}” is still pending. Please complete it before the deadline.`,
        priority: (past ? "urgent" : "important") as Priority,
        audience: "selected" as Audience,
        selection: { ...EMPTY_SELECTION, individuals: pending },
      };
    }
    if (studentId && roster.some((s) => s.id === studentId))
      return { title: "", body: "", priority: "normal" as Priority, audience: "selected" as Audience, selection: { ...EMPTY_SELECTION, individuals: [studentId] } };
    return { title: "", body: "", priority: "normal" as Priority, audience: "class" as Audience, selection: EMPTY_SELECTION };
    // Pre-fill once, from the link that opened the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [title, setTitle] = useState(prefill.title);
  const [body, setBody] = useState(prefill.body);
  const [priority, setPriority] = useState<Priority>(prefill.priority);
  const [audience, setAudience] = useState<Audience>(prefill.audience);
  const [selection, setSelection] = useState<Selection>(prefill.selection);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<number | null>(null);

  const recipients = audience === "class" ? roster : resolveSelection(selection, roster);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const r = schema.safeParse({ title, body });
    const errs = r.success ? {} : fieldErrors(r.error);
    if (recipients.length === 0) errs.recipients = "Choose at least one student.";
    if (Object.keys(errs).length) return setErrors(errs);
    // Stage 3: send_notification() re-resolves recipients in this class and inserts one row per student.
    sendNotification({
      title: title.trim(),
      body: body.trim(),
      priority,
      recipientCount: recipients.length,
      audienceLabel: audience === "class" ? "Entire class" : `${recipients.length} student${recipients.length === 1 ? "" : "s"}`,
      includesMe: recipients.some((s) => s.id === viewer.id),
    });
    setDone(recipients.length);
    setTitle("");
    setBody("");
    setPriority("normal");
    setAudience("class");
    setSelection(EMPTY_SELECTION);
    setErrors({});
  };

  return (
    <div className="mx-auto grid grid-cols-1 max-w-[1120px] gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0">
        <PageHeader title="Send notification" description={`Announcements and reminders for ${term.className}. Students see them in their notifications.`} showOnMobile />

        {done !== null && (
          <div role="status" className="mb-5 flex items-start gap-3 rounded-[var(--radius-card)] bg-tint-green px-4 py-3">
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
            <p className="flex-1 text-[14px]">Sent to {done} student{done === 1 ? "" : "s"}.</p>
            <button type="button" aria-label="Dismiss" onClick={() => setDone(null)} className="text-muted hover:text-fg">
              <X className="size-4" />
            </button>
          </div>
        )}

        <form noValidate onSubmit={submit} className="space-y-5">
          <Field label="Title" error={errors.title}>
            {(p) => <Input {...p} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Lab moved to Thursday" />}
          </Field>
          <Field label="Message" error={errors.body} hint={`${body.length}/1000`}>
            {(p) => <Textarea {...p} rows={4} value={body} maxLength={1000} onChange={(e) => setBody(e.target.value)} />}
          </Field>
          <div>
            <p className="mb-1.5 text-[13px] font-medium" id="np-label">Priority</p>
            <div role="radiogroup" aria-labelledby="np-label" className="inline-grid h-10 grid-cols-3 gap-0.5 rounded-[var(--radius-ctl)] border border-line-strong bg-input p-0.5">
              {(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={priority === p}
                  onClick={() => setPriority(p)}
                  className={cn(
                    "rounded-md px-4 text-[12.5px] font-medium",
                    priority === p ? (p === "urgent" ? "bg-tint-red text-danger" : p === "important" ? "bg-tint-amber text-warning" : "bg-accent-soft text-fg") : "text-muted hover:text-fg",
                  )}
                >
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>
          <RecipientSelector
            legend="Send to"
            roster={roster}
            audience={audience}
            onAudienceChange={setAudience}
            selection={selection}
            onSelectionChange={(s) => (setSelection(s), setErrors((e) => ({ ...e, recipients: "" })))}
            error={errors.recipients || null}
          />
          <div className="flex items-center gap-3 border-t border-line pt-4">
            <p className="text-[13px] text-muted">Completion status isn&apos;t changed by notifications.</p>
            <Button type="submit" className="ml-auto">
              <Send className="size-4" aria-hidden />
              Send to {recipients.length} student{recipients.length === 1 ? "" : "s"}
            </Button>
          </div>
        </form>
      </div>

      <aside className="min-w-0 lg:pt-[68px]">
        <h2 className="text-[15px] font-semibold">Sent</h2>
        {sent.length === 0 ? (
          <p className="mt-2 text-[13.5px] text-muted">Nothing sent yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {sent.map((n) => (
              <li key={n.id} className="py-3">
                <p className="text-[14px] font-medium">{n.title}</p>
                <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{n.body}</p>
                <p className="mt-1.5 flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
                  {n.audienceLabel} · {formatRelative(n.createdAt, now)}
                  {n.priority !== "normal" && <PriorityBadge p={n.priority} />}
                </p>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
