"use client";

import { MailCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { ActionResult } from "@/lib/auth/actions";

/** Six single-digit boxes that behave like one field: typing advances, backspace goes back, paste fills all. */
export function OtpInput({ value, onChange, invalid, disabled, onComplete }: { value: string; onChange: (v: string) => void; invalid?: boolean; disabled?: boolean; onComplete?: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, " ").slice(0, 6).split("");

  const setAt = (i: number, d: string) => {
    const next = (value.slice(0, i) + d + value.slice(i + 1)).replace(/\s/g, "").slice(0, 6);
    onChange(next);
    if (next.length === 6) onComplete?.(next);
  };

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="6-digit code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d.trim()}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          maxLength={i === 0 ? 6 : 1}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (v.length > 1) {
              // Paste or phone auto-fill of the whole code.
              const code = v.slice(0, 6);
              onChange(code);
              refs.current[Math.min(code.length, 5)]?.focus();
              if (code.length === 6) onComplete?.(code);
              return;
            }
            if (!v) return;
            setAt(i, v);
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              if (d.trim()) onChange(value.slice(0, i) + value.slice(i + 1));
              else if (i > 0) {
                onChange(value.slice(0, i - 1) + value.slice(i));
                refs.current[i - 1]?.focus();
              }
            } else if (e.key === "ArrowLeft") refs.current[i - 1]?.focus();
            else if (e.key === "ArrowRight") refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            e.preventDefault();
            const code = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (!code) return;
            onChange(code);
            refs.current[Math.min(code.length, 5)]?.focus();
            if (code.length === 6) onComplete?.(code);
          }}
          className={cn(
            "tnum h-13 w-full min-w-0 rounded-[var(--radius-ctl)] border bg-input text-center text-[22px] font-semibold outline-none transition-colors focus:border-accent focus:ring-3 focus:ring-accent/15 disabled:opacity-60",
            invalid ? "border-danger" : "border-line-strong",
          )}
        />
      ))}
    </div>
  );
}

/**
 * "Enter the code we sent" block used by sign-up and unverified log-ins.
 * The resend countdown is only a hint; the server enforces the real cooldown.
 */
export function OtpStep({
  email,
  submitLabel,
  initialCooldown = 60,
  preview,
  onVerify,
  onResend,
  extra,
}: {
  email: string;
  submitLabel: string;
  initialCooldown?: number;
  preview?: boolean;
  onVerify: (code: string) => Promise<ActionResult>;
  onResend: () => Promise<ActionResult<{ resendIn: number }>>;
  extra?: React.ReactNode;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldown);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const verify = async (c = code) => {
    if (!/^\d{6}$/.test(c)) return setError("Enter all 6 digits.");
    setBusy(true);
    setError(null);
    const r = await onVerify(c);
    setBusy(false);
    if (!r.ok) setError(r.fields?.code ?? r.error ?? "That code didn't work.");
  };

  const resend = async () => {
    setInfo(null);
    setError(null);
    const r = await onResend();
    if (r.ok) {
      setCooldown(r.resendIn);
      setCode("");
      setInfo("A new code is on its way.");
    } else {
      setError(r.error ?? "Couldn't send a new code.");
      if (r.retryAfter) setCooldown(r.retryAfter);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        verify();
      }}
      className="space-y-4"
    >
      <div className="flex gap-3 rounded-[var(--radius-card)] bg-accent-wash px-4 py-3">
        <MailCheck className="mt-0.5 size-5 shrink-0 text-accent-strong" aria-hidden />
        <p className="text-[13.5px] leading-snug">
          We sent a 6-digit code to <span className="font-semibold break-all">{email}</span>. It expires in 10 minutes. Check spam if you don&apos;t see it.
        </p>
      </div>
      {preview && (
        <p className="rounded-md bg-tint-amber px-3 py-2 text-[12.5px] text-warning">
          Design preview: no email is sent yet. Use code <span className="font-semibold">123456</span>.
        </p>
      )}
      {extra}
      <div>
        <OtpInput value={code} onChange={(v) => (setCode(v), setError(null))} invalid={!!error} disabled={busy} onComplete={(v) => verify(v)} />
        {error && <p className="mt-2 text-[13px] text-danger" role="alert">{error}</p>}
        {info && !error && <p className="mt-2 text-[13px] text-success" role="status">{info}</p>}
      </div>
      <Button type="submit" className="h-11 w-full" disabled={busy}>
        {busy ? "Checking…" : submitLabel}
      </Button>
      <p className="text-center text-[13px] text-muted">
        Didn&apos;t get it?{" "}
        {cooldown > 0 ? (
          <span className="tnum">Resend in {cooldown}s</span>
        ) : (
          <button type="button" onClick={resend} className="font-medium text-accent-strong hover:underline">
            Send a new code
          </button>
        )}
      </p>
    </form>
  );
}
