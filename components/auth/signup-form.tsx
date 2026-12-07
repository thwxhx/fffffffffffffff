"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { parseAdmissionNo, suggestAdmissionNo } from "@/lib/admission";
import { resendSignupCode, sendSignupCode, verifySignupCode } from "@/lib/auth/actions";
import type { AuthConfig } from "@/lib/auth/config";
import { PASSWORD_MIN, signupSchema } from "@/lib/validation/auth";
import { fieldErrors } from "@/lib/validation/profile";
import { OtpStep } from "./otp-step";
import { PasswordInput } from "./password-input";

type Form = { fullName: string; email: string; admissionNo: string; batchId: string; rollNo: string; password: string; confirmPassword: string };

export function SignupForm({ config }: { config: Omit<AuthConfig, "preview"> & { preview: boolean } }) {
  const router = useRouter();
  const [f, setF] = useState<Form>({ fullName: "", email: "", admissionNo: "", batchId: "", rollNo: "", password: "", confirmPassword: "" });
  const [admTouched, setAdmTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ email: string; resendIn: number; preview: boolean } | null>(null);

  const schema = useMemo(() => signupSchema(config.emailDomain, config.admission), [config]);
  const set = (k: keyof Form, v: string) => {
    setF((x) => {
      const next = { ...x, [k]: v };
      // Suggest the admission number from the email (b26co152@… → b26co152) until the student edits it.
      if (k === "email" && !admTouched) next.admissionNo = suggestAdmissionNo(v, config.admission) ?? "";
      return next;
    });
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  const checkField = (k: keyof Form) => {
    const r = schema.safeParse(f);
    const msg = r.success ? "" : fieldErrors(r.error)[k] ?? "";
    if (f[k]) setErrors((e) => ({ ...e, [k]: msg }));
  };

  const adm = f.admissionNo.trim() ? parseAdmissionNo(f.admissionNo, config.admission) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const r = schema.safeParse(f);
    if (!r.success) return setErrors(fieldErrors(r.error));
    setBusy(true);
    const res = await sendSignupCode(f);
    setBusy(false);
    if (!res.ok) {
      if (res.fields) setErrors(res.fields);
      return setFormError(res.error ?? null);
    }
    setSent({ email: r.data.email, resendIn: res.resendIn, preview: !!res.preview });
  };

  if (sent) {
    const cls = config.classes.find((c) => c.batchId === f.batchId);
    return (
      <div>
        <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Check your email</h1>
        <p className="mt-1 mb-6 text-[14px] text-muted">Enter the code to finish creating your account.</p>
        <div className="mb-5 flex items-start gap-3 rounded-[var(--radius-card)] border border-line px-4 py-3 text-[13.5px]">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{f.fullName.trim()}</p>
            <p className="truncate text-muted">
              {cls?.name} · Roll {f.rollNo}
              {f.admissionNo && ` · ${f.admissionNo.toUpperCase()}`}
            </p>
          </div>
          <button type="button" onClick={() => setSent(null)} className="inline-flex items-center gap-1 text-[13px] font-medium text-accent-strong hover:underline">
            <Pencil className="size-3.5" aria-hidden /> Edit
          </button>
        </div>
        <OtpStep
          email={sent.email}
          submitLabel="Verify & create account"
          initialCooldown={sent.resendIn}
          preview={sent.preview}
          extra={<p className="text-[12.5px] text-muted">If this email already has an account, no code is sent. <Link href="/login" className="font-medium text-accent-strong hover:underline">Log in</Link> or reset your password instead.</p>}
          onResend={() => resendSignupCode(sent.email)}
          onVerify={async (code) => {
            const r = await verifySignupCode(sent.email, code);
            if (r.ok) {
              router.replace(r.redirectTo);
              router.refresh();
            }
            return r;
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-[24px] font-semibold tracking-[-0.02em]">Create your account</h1>
      <p className="mt-1 mb-6 text-[14px] text-muted">
        Already have one? <Link href="/login" className="font-medium text-accent-strong hover:underline">Log in</Link>
      </p>

      <form noValidate onSubmit={submit} className="space-y-4">
        <Field label="Full name" error={errors.fullName}>
          {(p) => <Input {...p} value={f.fullName} autoComplete="name" onChange={(e) => set("fullName", e.target.value)} onBlur={() => checkField("fullName")} />}
        </Field>
        <Field label="College email" error={errors.email} hint={!errors.email ? `Your @${config.emailDomain} address` : undefined}>
          {(p) => (
            <Input {...p} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} value={f.email}
              placeholder={`yourname@${config.emailDomain}`} onChange={(e) => set("email", e.target.value)} onBlur={() => checkField("email")} />
          )}
        </Field>
        <Field
          label="Admission number"
          optional
          error={errors.admissionNo}
          hint={!errors.admissionNo ? (adm?.ok ? `${adm.data.year} · ${adm.data.branch.name}` : "From your ID card, e.g. B26CO152") : undefined}
        >
          {(p) => (
            <Input {...p} value={f.admissionNo} autoCapitalize="characters" spellCheck={false} className="uppercase"
              onChange={(e) => (setAdmTouched(true), set("admissionNo", e.target.value.replace(/\s/g, "")))} onBlur={() => checkField("admissionNo")} />
          )}
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
          <Field label="Class" error={errors.batchId}>
            {(p) => (
              <Select {...p} value={f.batchId} onChange={(e) => set("batchId", e.target.value)}>
                <option value="">Choose…</option>
                {config.classes.map((c) => (
                  <option key={c.batchId} value={c.batchId}>{c.name} · {c.department}</option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Roll no." error={errors.rollNo}>
            {(p) => <Input {...p} inputMode="numeric" value={f.rollNo} onChange={(e) => set("rollNo", e.target.value.replace(/\D/g, ""))} onBlur={() => checkField("rollNo")} />}
          </Field>
        </div>
        <Field label="Password" error={errors.password} hint={!errors.password ? `At least ${PASSWORD_MIN} characters, with a letter and a number` : undefined}>
          {(p) => <PasswordInput {...p} autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} onBlur={() => checkField("password")} />}
        </Field>
        <Field label="Confirm password" error={errors.confirmPassword}>
          {(p) => <PasswordInput {...p} autoComplete="new-password" value={f.confirmPassword} onChange={(e) => set("confirmPassword", e.target.value)} onBlur={() => checkField("confirmPassword")} />}
        </Field>
        {formError && <p className="rounded-md bg-tint-red px-3 py-2 text-[13px] text-danger" role="alert">{formError}</p>}
        <Button type="submit" className="h-11 w-full" disabled={busy}>
          {busy ? "Sending…" : "Send code"}
        </Button>
        <p className="text-center text-[12.5px] text-muted">Picked the wrong class? You can ask the admin to fix it later from your profile.</p>
      </form>
    </div>
  );
}
