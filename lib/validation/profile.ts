import { z } from "zod";

/** Shared by the profile form (instant feedback) and the server action (the real check). */
export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(80, "Keep it under 80 characters.")
    .regex(/^[\p{L}][\p{L} .'-]*$/u, "Use letters, spaces, dots, hyphens or apostrophes only."),
  rollNo: z.coerce
    .number({ message: "Enter your roll number." })
    .int("Roll number must be a whole number.")
    .min(1, "Roll number must be 1 or more.")
    .max(999, "Roll number must be 999 or less."),
});

export const classChangeSchema = z.object({
  toBatchId: z.string().min(1, "Choose the class you should be in."),
  reason: z.string().trim().max(300, "Keep the reason under 300 characters.").optional(),
});

export const BUG_MAX_BYTES = 5 * 1024 * 1024;
export const BUG_TYPES = ["image/png", "image/jpeg", "image/webp"];

export const bugSchema = z.object({
  title: z.string().trim().min(5, "Give it a short title (5+ characters).").max(120, "Keep the title under 120 characters."),
  description: z
    .string()
    .trim()
    .min(10, "Describe what happened (10+ characters).")
    .max(2000, "Keep it under 2000 characters."),
});

export function checkScreenshot(file: File | null): string | null {
  if (!file) return null;
  if (!BUG_TYPES.includes(file.type)) return "Screenshots must be PNG, JPG or WebP.";
  if (file.size > BUG_MAX_BYTES) return "Screenshots must be 5 MB or smaller.";
  return null;
}

/** First error message per field, for showing under inputs. */
export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const k = String(issue.path[0] ?? "form");
    out[k] ??= issue.message;
  }
  return out;
}
