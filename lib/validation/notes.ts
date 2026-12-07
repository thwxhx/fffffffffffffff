import { z } from "zod";
import { isDriveUrl } from "../url";

/** Same rules the database enforces with a check constraint on notes.drive_url. */
export const noteSchema = z.object({
  title: z.string().trim().min(2, "Add a title.").max(120, "Keep the title under 120 characters."),
  description: z.string().trim().max(300, "Keep the description under 300 characters."),
  driveUrl: z.string().trim().refine(isDriveUrl, "Paste a Google Drive or Google Docs link (https://drive.google.com/… or https://docs.google.com/…)."),
});

export const moduleSchema = z.object({
  name: z.string().trim().min(1, "Name the module.").max(60, "Keep it under 60 characters."),
});

export const subjectSchema = z.object({
  name: z.string().trim().min(2, "Enter the subject name.").max(80, "Keep it under 80 characters."),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,12}$/, "Use 2–12 letters or digits, e.g. MAT101."),
});
