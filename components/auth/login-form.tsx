"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { resendSignupCode, signIn, verifySignupCode } from "@/lib/auth/actions";
import { loginSchema } from "@/lib/validation/auth";
import { fieldErrors } from "@/lib/validation/profile";
import { OtpStep } from "./otp-step";
import { PasswordInput } from "./password-input";

export function LoginForm({ emailDomain, next, preview }: { emailDomain: string; next?: string; preview: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState<{ email: string; resendIn: number; preview: boolean } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const r = loginSchema(emailDomain).safeParse({ email, password });
    if (!r.success) return setErrors(fieldErrors(r.error));
    setErrors({});
    setBusy(true);
    const res = await signIn({ email, password, next });
    if (res.ok) {
      router.replace(res.redirectTo);
      router.refresh();
      return;
    }
    if (res.reason === "unconfirmed") {
      // Signed up but never entered the code: send a fresh one and verify right here.
      const sent = await resendSignupCode(r.data.email);
      setBusy(false);
      if (sent.ok) return setVerifying({ email: r.data.email, resendIn: sent.resendIn, preview: !!sent.preview });
      return setFormError(sent.error ?? "Couldn't send a verification code.");
    }
    setBusy(false);
    if (res.fields) setErrors(res.fields);
    setFormError(res.error ?? null);
  };

  if (verifying)
    return (
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Verify your email</h1>
        <p className="mt-1 mb-6 text-[14px] text-muted">Your account isn&apos;t verified yet. Enter the code to finish, then you&apos;re in.</p>
        <OtpStep
          email={verifying.email}
          submitLabel="Verify & log in"
          initialCooldown={verifying.resendIn}
          preview={verifying.preview}
          onResend={() => resendSignupCode(verifying.email)}
          onVerify={async (code) => {
            const r = await verifySignupCode(verifying.email, code);
            if (r.ok) {
              router.replace(r.redirectTo);
              router.refresh();
            }
            return r;
          }}
        />
      </div>
    );

  return (
    <div>
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Welcome back</h1>
      <p className="mt-1 mb-6 text-[14px] text-muted">
        New here? <Link href="/signup" className="font-medium text-accent-strong hover:underline">Create an account</Link>
      </p>
      {preview && (
        <p className="mb-4 rounded-md bg-tint-amber px-3 py-2 text-[12.5px] text-warning">
          Design preview: Supabase isn&apos;t connected yet, so any valid college email and password opens the app.
        </p>
      )}
      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="College email" error={errors.email}>
          {(p) => (
            <Input {...p} type="email" inputMode="email" autoComplete="username" autoCapitalize="none" spellCheck={false}
              placeholder={`yourname@${emailDomain}`} value={email} onChange={(e) => (setEmail(e.target.value), setErrors((x) => ({ ...x, email: "" })))} />
          )}
        </Field>
        <div>
          <div className="mb-1.5 flex items-baseline justify-between">
            <label htmlFor="login-password" className="text-[13px] font-medium">Password</label>
            <Link href="/forgot-password" className="text-[13px] font-medium text-accent-strong hover:underline">Forgot password?</Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            value={password}
            aria-invalid={!!errors.password || undefined}
            onChange={(e) => (setPassword(e.target.value), setErrors((x) => ({ ...x, password: "" })))}
          />
          {errors.password && <p className="mt-1.5 text-[12.5px] text-danger">{errors.password}</p>}
        </div>
        {formError && <p className="rounded-md bg-tint-red px-3 py-2 text-[13px] text-danger" role="alert">{formError}</p>}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </div>
  );
}
