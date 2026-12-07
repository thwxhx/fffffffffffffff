"use server";

import { redirect } from "next/navigation";
import { checkCollegeEmail, normaliseEmail } from "../admission";
import { createAdminClient } from "../supabase/admin";
import { isSupabaseConfigured } from "../supabase/env";
import { createClient } from "../supabase/server";
import { codeSchema, loginSchema, resetSchema, signupSchema } from "../validation/auth";
import { fieldErrors } from "../validation/profile";
import { getAuthConfig } from "./config";
import { previewCheckCode } from "./preview";

/**
 * Sign-in server actions. These run only on the server; the browser never sees
 * the secret key or talks to the rate-limit table.
 *
 * Supabase setup this relies on (done in Stage 3, see docs/stage3-checklist.md):
 *  - Auth → "Confirm email" ON, OTP length 6, OTP expiry 600 s
 *  - "Confirm signup" and "Reset password" email templates show {{ .Token }} (the code), not a link
 *  - Custom SMTP = Brevo
 *  - DB functions: signup_precheck, auth_throttle, public_signup_config, plus the
 *    before-user-created hook that rejects non-college emails and the trigger that
 *    creates the profile only after the email is verified.
 */

export type ActionResult<T extends object = object> =
  | ({ ok: true; preview?: boolean } & T)
  | { ok: false; error?: string; fields?: Record<string, string>; reason?: "unconfirmed" | "locked" | "cooldown"; retryAfter?: number };

const RESEND_SECONDS = 60;

/** Safe internal redirect target: must be a path on this site. */
function safeNext(next: unknown) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/** Atomic per-email limiter in the database: send cooldown, sends/hour, wrong-code lockout. */
async function throttle(email: string, kind: "signup" | "reset", action: "send" | "verify_fail" | "verify_ok" | "check") {
  const { data, error } = await createAdminClient().rpc("auth_throttle", { p_email: email, p_kind: kind, p_action: action });
  if (error) throw new Error(`Rate limiter failed: ${error.message}`);
  return data as { allowed: boolean; reason: "cooldown" | "hourly" | "locked" | null; retry_after: number };
}

function throttleError(t: { reason: string | null; retry_after: number }): ActionResult {
  const mins = Math.ceil(t.retry_after / 60);
  if (t.reason === "locked") return { ok: false, reason: "locked", retryAfter: t.retry_after, error: `Too many wrong codes. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
  if (t.reason === "hourly") return { ok: false, reason: "cooldown", retryAfter: t.retry_after, error: `Too many codes requested. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
  return { ok: false, reason: "cooldown", retryAfter: t.retry_after, error: `Please wait ${t.retry_after} seconds before asking for another code.` };
}

function friendly(e: { code?: string; status?: number; message: string }) {
  if (e.status === 429 || e.code === "over_email_send_rate_limit" || e.code === "over_request_rate_limit") return "Too many attempts right now. Wait a minute and try again.";
  if (e.code === "weak_password") return "Choose a stronger password.";
  if (e.code === "otp_expired") return "That code is incorrect or has expired.";
  return "Something went wrong. Please try again.";
}

/* ---------------- Sign up ---------------- */

export async function sendSignupCode(raw: Record<string, string>): Promise<ActionResult<{ resendIn: number }>> {
  const cfg = await getAuthConfig();
  const parsed = signupSchema(cfg.emailDomain, cfg.admission).safeParse(raw);
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  const v = parsed.data;
  if (!cfg.classes.some((c) => c.batchId === v.batchId)) return { ok: false, fields: { batchId: "Choose a class from the list." } };

  if (cfg.preview) return { ok: true, preview: true, resendIn: RESEND_SECONDS };

  // Roll number free in the class? Admission number unused? (server-side; the browser can't skip this)
  const admin = createAdminClient();
  const { data: pre, error: preErr } = await admin.rpc("signup_precheck", {
    p_batch_id: v.batchId,
    p_roll_no: v.rollNo,
    p_admission_no: v.admissionNo || null,
  });
  if (preErr) return { ok: false, error: "Couldn't check your details. Please try again." };
  const fields: Record<string, string> = {};
  if (pre?.roll_taken) fields.rollNo = "This roll number is already registered in that class. Check it, or contact the admin.";
  if (pre?.admission_taken) fields.admissionNo = "This admission number is already registered.";
  if (Object.keys(fields).length) return { ok: false, fields };

  const t = await throttle(v.email, "signup", "send");
  if (!t.allowed) return throttleError(t) as ActionResult<{ resendIn: number }>;

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: v.email,
    password: v.password,
    // Only these fields are read by the profile trigger; role/status are always set by the database.
    options: { data: { full_name: v.fullName, batch_id: v.batchId, roll_no: v.rollNo, admission_no: v.admissionNo || null } },
  });
  if (error) return { ok: false, error: friendly(error) };
  // If the email already has an account, Supabase sends nothing and returns no error
  // (so nobody can probe which emails exist). The screen says so neutrally.
  return { ok: true, resendIn: RESEND_SECONDS };
}

export async function resendSignupCode(rawEmail: string): Promise<ActionResult<{ resendIn: number }>> {
  const cfg = await getAuthConfig();
  const email = normaliseEmail(rawEmail);
  const bad = checkCollegeEmail(email, cfg.emailDomain);
  if (bad) return { ok: false, error: bad };
  if (cfg.preview) return { ok: true, preview: true, resendIn: RESEND_SECONDS };

  const t = await throttle(email, "signup", "send");
  if (!t.allowed) return throttleError(t) as ActionResult<{ resendIn: number }>;
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error) return { ok: false, error: friendly(error) };
  return { ok: true, resendIn: RESEND_SECONDS };
}

export async function verifySignupCode(rawEmail: string, rawCode: string): Promise<ActionResult<{ redirectTo: string }>> {
  const cfg = await getAuthConfig();
  const email = normaliseEmail(rawEmail);
  const code = codeSchema.safeParse(rawCode);
  if (!code.success) return { ok: false, fields: { code: code.error.issues[0].message } };
  const after = cfg.requireApproval ? "/pending-approval" : "/";

  if (cfg.preview) return previewCheckCode(code.data) ? { ok: true, preview: true, redirectTo: after } : { ok: false, fields: { code: "That code is incorrect or has expired." } };

  const lock = await throttle(email, "signup", "check");
  if (!lock.allowed) return throttleError(lock) as ActionResult<{ redirectTo: string }>;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: code.data, type: "email" });
  if (error) {
    const t = await throttle(email, "signup", "verify_fail");
    if (!t.allowed) return throttleError(t) as ActionResult<{ redirectTo: string }>;
    return { ok: false, fields: { code: friendly({ ...error, code: "otp_expired" }) } };
  }
  await throttle(email, "signup", "verify_ok");
  // The account is now confirmed; the database trigger has just created the profile.
  return { ok: true, redirectTo: after };
}

/* ---------------- Log in ---------------- */

export async function signIn(raw: { email: string; password: string; next?: string }): Promise<ActionResult<{ redirectTo: string }>> {
  const cfg = await getAuthConfig();
  const parsed = loginSchema(cfg.emailDomain).safeParse(raw);
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  if (cfg.preview) return { ok: true, preview: true, redirectTo: safeNext(raw.next) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return { ok: false, reason: "unconfirmed", error: "Your email isn't verified yet." };
    if (error.code === "invalid_credentials") return { ok: false, error: "Email or password is incorrect." };
    return { ok: false, error: friendly(error) };
  }
  // Pending / suspended accounts are sent to /pending-approval by the app layout.
  return { ok: true, redirectTo: safeNext(raw.next) };
}

export async function signOut() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}

/* ---------------- Forgot password ---------------- */

export async function sendResetCode(rawEmail: string): Promise<ActionResult<{ resendIn: number }>> {
  const cfg = await getAuthConfig();
  const email = normaliseEmail(rawEmail);
  const bad = checkCollegeEmail(email, cfg.emailDomain);
  if (bad) return { ok: false, fields: { email: bad } };
  if (cfg.preview) return { ok: true, preview: true, resendIn: RESEND_SECONDS };

  const t = await throttle(email, "reset", "send");
  if (!t.allowed) return throttleError(t) as ActionResult<{ resendIn: number }>;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email);
  // Same answer whether or not the account exists.
  if (error && error.status === 429) return { ok: false, error: friendly(error) };
  return { ok: true, resendIn: RESEND_SECONDS };
}

export async function resetPassword(raw: { email: string; code: string; password: string; confirmPassword: string }): Promise<ActionResult<{ redirectTo: string }>> {
  const cfg = await getAuthConfig();
  const email = normaliseEmail(raw.email);
  const parsed = resetSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, fields: fieldErrors(parsed.error) };
  if (cfg.preview) return previewCheckCode(parsed.data.code) ? { ok: true, preview: true, redirectTo: "/" } : { ok: false, fields: { code: "That code is incorrect or has expired." } };

  const lock = await throttle(email, "reset", "check");
  if (!lock.allowed) return throttleError(lock) as ActionResult<{ redirectTo: string }>;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email, token: parsed.data.code, type: "recovery" });
  if (error) {
    const t = await throttle(email, "reset", "verify_fail");
    if (!t.allowed) return throttleError(t) as ActionResult<{ redirectTo: string }>;
    return { ok: false, fields: { code: "That code is incorrect or has expired." } };
  }
  await throttle(email, "reset", "verify_ok");
  const { error: upErr } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (upErr) return { ok: false, fields: { password: friendly(upErr) } };
  return { ok: true, redirectTo: "/" };
}
