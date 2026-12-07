import { z } from "zod";
import { safeHttpUrl } from "../url";

const CATEGORIES = ["assignment", "tutorial", "homework", "self_study", "lab", "other"] as const;
const PRIORITIES = ["normal", "important", "urgent"] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

/**
 * Shared by the CR form and (Stage 3) the publish/update server action.
 * `dueAt` is built from the CR's local date + time and stored as a timestamp.
 */
export const assignmentSchema = z
  .object({
    title: z.string().trim().min(3, "Give it a title (3+ characters).").max(150, "Keep the title under 150 characters."),
    description: z.string().trim().max(5000, "Keep instructions under 5000 characters."),
    subjectId: z.string().min(1, "Choose a subject."),
    category: z.enum(CATEGORIES, { message: "Choose a category." }),
    priority: z.enum(PRIORITIES),
    assignedOn: z.string().regex(DATE, "Pick the assigned date."),
    dueDate: z.string().regex(DATE, "Pick a deadline date."),
    dueTime: z.string().regex(TIME, "Pick a deadline time."),
    attachmentUrl: z
      .string()
      .trim()
      .max(2000)
      .refine((v) => !v || !!safeHttpUrl(v), "Enter a full link starting with https://"),
    facultyName: z.string().trim().max(80, "Keep it under 80 characters."),
    audience: z.enum(["class", "selected"]),
    recipientCount: z.number().int().min(0),
  })
  .superRefine((v, ctx) => {
    if (v.dueDate && v.assignedOn && v.dueDate < v.assignedOn)
      ctx.addIssue({ code: "custom", path: ["dueDate"], message: "The deadline can't be before the assigned date." });
    if (v.audience === "selected" && v.recipientCount === 0)
      ctx.addIssue({ code: "custom", path: ["recipients"], message: "Select at least one student, or assign to the entire class." });
  });

export type AssignmentInput = z.infer<typeof assignmentSchema>;

/** Local date + time → Date (in the CR's own timezone). */
export function toDueDate(date: string, time: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

export function localDateInput(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function localTimeInput(d: Date) {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
