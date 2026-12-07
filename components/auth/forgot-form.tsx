"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MailCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { checkCollegeEmail, normaliseEmail } from "@/lib/admission";
import { resetPassword, sendResetCode } from "@/lib/auth/actions";
import { PASSWORD_MIN, resetSchema } from "@/lib/validation/auth";
import { fieldErrors } from "@/lib/validation/profile";
import { OtpInput } from "./otp-step";
import { PasswordInput } from "./password-input";

/** Two steps: email → (code + new password). Same answer whether or not the account exists. */
export function ForgotForm({ emailDomain }: { emailDomain: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<{ email: string; preview: boolean } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async (target: string) => {
    setFormError(null);
    const bad = checkCollegeEmail(target, emailDomain);
    if (bad) return setErrors({ email: bad });
    setBusy(true);
    const r = await sendResetCode(target);
    setBusy(false);
    if (!r.ok) {
      if (r.fields) setErrors(r.fields);
      if (r.retryAfter) setCooldown(r.retryAfter);
      return setFormError(r.error ?? null);
    }
    setErrors({});
    setCooldown(r.resendIn);
    setStep({ email: normaliseEmail(target), preview: !!r.preview });
  };

  if (!step)
    return (
      <div>
        <Link href="/login" className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
          <ArrowLeft className="size-4" aria-hidden /> Back to log in
        </Link>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Reset your password</h1>
        <p className="mt-1 mb-6 text-[14px] text-muted">We&apos;ll email you a 6-digit code.</p>
        <form noValidate onSubmit={(e) => (e.preventDefault(), send(email))} className="space-y-4">
          <Field label="College email" error={errors.email}>
            {(p) => <Input {...p} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" placeholder={`yourname@${emailDomain}`} value={email} onChange={(e) => (setEmail(e.target.value), setErrors({}))} />}
          </Field>
          {formError && <p className="rounded-md bg-tint-red px-3 py-2 text-[13px] text-danger" role="alert">{formError}</p>}
          <Button type="submit" className="h-11 w-full" disabled={busy || cooldown > 0}>
            {busy ? "Sending…" : cooldown > 0 ? `Try again in ${cooldown}s` : "Send code"}
          </Button>
        </form>
      </div>
    );

  return (
    <div>
      <button type="button" onClick={() => (setStep(null), setCode(""), setErrors({}))} className="mb-6 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted hover:text-fg">
        <ArrowLeft className="size-4" aria-hidden /> Use a different email
      </button>
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Choose a new password</h1>
      <div className="mt-4 mb-5 flex gap-3 rounded-[var(--radius-card)] bg-accent-wash px-4 py-3">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-accent-strong" aria-hidden />
        <p className="text-[13.5px] leading-snug">
          If <span className="font-semibold break-all">{step.email}</span> has an account, a code is on its way. It expires in 10 minutes.
        </p>
      </div>
      {step.preview && (
        <p className="mb-4 rounded-md bg-tint-amber px-3 py-2 text-[12.5px] text-warning">
          Design preview: no email is sent yet. Use code <span className="font-semibold">123456</span>.
        </p>
      )}
      <form
        noValidate
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setFormError(null);
          const r = resetSchema.safeParse({ code, password, confirmPassword: confirm });
          if (!r.success) return setErrors(fieldErrors(r.error));
          setBusy(true);
          const res = await resetPassword({ email: step.email, code, password, confirmPassword: confirm });
          setBusy(false);
          if (res.ok) {
            router.replace(res.redirectTo);
            router.refresh();
            return;
          }
          if (res.fields) setErrors(res.fields);
          setFormError(res.error ?? null);
        }}
      >
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Code</p>
          <OtpInput value={code} onChange={(v) => (setCode(v), setErrors((x) => ({ ...x, code: "" })))} invalid={!!errors.code} />
          {errors.code && <p className="mt-1.5 text-[12.5px] text-danger">{errors.code}</p>}
        </div>
        <Field label="New password" error={errors.password} hint={!errors.password ? `At least ${PASSWORD_MIN} characters, with a letter and a number` : undefined}>
          {(p) => <PasswordInput {...p} autoComplete="new-password" value={password} onChange={(e) => (setPassword(e.target.value), setErrors((x) => ({ ...x, password: "" })))} />}
        </Field>
        <Field label="Confirm new password" error={errors.confirmPassword}>
          {(p) => <PasswordInput {...p} autoComplete="new-password" value={confirm} onChange={(e) => (setConfirm(e.target.value), setErrors((x) => ({ ...x, confirmPassword: "" })))} />}
        </Field>
        {formError && <p className="rounded-md bg-tint-red px-3 py-2 text-[13px] text-danger" role="alert">{formError}</p>}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy ? "Saving…" : "Save password & log in"}
        </Button>
        <p className="text-center text-[13px] text-muted">
          Didn&apos;t get a code?{" "}
          {cooldown > 0 ? (
            <span className="tnum">Resend in {cooldown}s</span>
          ) : (
            <button type="button" onClick={() => send(step.email)} className="font-medium text-accent-strong hover:underline">Send a new code</button>
          )}
        </p>
      </form>
    </div>
  );
}
