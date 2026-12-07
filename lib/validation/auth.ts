import { z } from "zod";
import { checkCollegeEmail, normaliseEmail, parseAdmissionNo, type AdmissionConfig } from "../admission";

/**
 * Auth form rules, shared by the forms (instant feedback) and the server actions
 * (the real check). In Stage 3 the database also rejects non-college emails in a
 * "before user created" auth hook, so even direct API calls can't get around it.
 */

export const PASSWORD_MIN = 8;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(72, "Use 72 characters or fewer.") // bcrypt limit
  .refine((v) => /[a-zA-Z]/.test(v) && /\d/.test(v), "Include at least one letter and one number.");

export const codeSchema = z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code.");

export function emailSchema(domain: string) {
  return z
    .string()
    .transform(normaliseEmail)
    .superRefine((v, ctx) => {
      const err = checkCollegeEmail(v, domain);
      if (err) ctx.addIssue({ code: "custom", message: err });
    });
}

export function signupSchema(domain: string, admission: AdmissionConfig) {
  return z
    .object({
      fullName: z
        .string()
        .trim()
        .min(2, "Enter your full name.")
        .max(80, "Keep it under 80 characters.")
        .regex(/^[\p{L}][\p{L} .'-]*$/u, "Use letters, spaces, dots, hyphens or apostrophes only."),
      email: emailSchema(domain),
      admissionNo: z
        .string()
        .trim()
        .toLowerCase()
        .superRefine((v, ctx) => {
          if (!v) return; // optional
          const r = parseAdmissionNo(v, admission);
          if (!r.ok) ctx.addIssue({ code: "custom", message: r.error });
        }),
      batchId: z.string().min(1, "Choose your class."),
      rollNo: z.coerce
        .number({ message: "Enter your roll number." })
        .int("Roll number must be a whole number.")
        .min(1, "Roll number must be 1 or more.")
        .max(999, "Roll number must be 999 or less."),
      password: passwordSchema,
      confirmPassword: z.string(),
    })
    .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords don't match." });
}

export type SignupInput = z.infer<ReturnType<typeof signupSchema>>;

export const loginSchema = (domain: string) =>
  z.object({
    email: emailSchema(domain),
    password: z.string().min(1, "Enter your password."),
  });

export const resetSchema = z
  .object({
    code: codeSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords don't match." });
