/**
 * College email + admission number rules.
 *
 * - Email: ANY username is fine; the only rule is the configured domain (mace.ac.in).
 * - Admission number (e.g. b26co152) is a separate, optional field:
 *     prefix  "b"   batch/category prefix (configurable list)
 *     year    "26"  two-digit admission year
 *     branch  "co"  branch code, must be an active configured branch
 *     serial  "152" student-specific number (configurable digit range)
 *   Branches live in the database (`branches` table), managed in Admin → Settings.
 * The same functions run in the browser (instant feedback) and on the server (the real check).
 */

export interface Branch {
  code: string; // stored lowercase, e.g. "co"
  name: string; // "Computer Science and Engineering (Data Science)"
  active: boolean;
}

export interface AdmissionConfig {
  prefixes: string[]; // lowercase, e.g. ["b"]
  serialMin: number; // digits
  serialMax: number;
  branches: Branch[];
}

/** Starting values; the admin adds/edits branches without code changes. */
export const DEFAULT_ADMISSION_CONFIG: AdmissionConfig = {
  prefixes: ["b"],
  serialMin: 1,
  serialMax: 4,
  branches: [
    { code: "co", name: "Computer Science and Engineering (Data Science)", active: true },
    { code: "cs", name: "Computer Science and Engineering", active: true },
    { code: "ee", name: "Electrical and Electronics Engineering", active: true },
    { code: "ec", name: "Electronics and Communication Engineering", active: true },
  ],
};

export const DEFAULT_EMAIL_DOMAIN = "mace.ac.in";

const EMAIL_SHAPE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/;

export function normaliseEmail(raw: string) {
  return raw.trim().toLowerCase();
}

/** Null if allowed, otherwise a message. Only the domain is checked; any username works. */
export function checkCollegeEmail(raw: string, domain = DEFAULT_EMAIL_DOMAIN): string | null {
  const email = normaliseEmail(raw);
  if (!email) return "Enter your college email.";
  if (!EMAIL_SHAPE.test(email) || email.includes("..")) return "That doesn't look like a valid email address.";
  if (email.split("@")[1] !== domain.toLowerCase()) return `Use your college email ending in @${domain}.`;
  return null;
}

export interface ParsedAdmission {
  value: string; // normalised, lowercase
  prefix: string;
  year: number; // full year, e.g. 2026
  branch: Branch;
  serial: string;
}

const SHAPE = /^([a-z]+)(\d{2})([a-z]+)(\d+)$/;

/** Validate an admission number against the configured prefixes, branches and serial length. */
export function parseAdmissionNo(raw: string, cfg: AdmissionConfig): { ok: true; data: ParsedAdmission } | { ok: false; error: string } {
  const value = raw.trim().toLowerCase();
  const m = value.match(SHAPE);
  if (!m) return { ok: false, error: "Use the format on your ID card, e.g. b26co152." };
  const [, prefix, yy, code, serial] = m;
  if (!cfg.prefixes.includes(prefix)) return { ok: false, error: `“${prefix}” isn't a recognised admission prefix.` };
  const branch = cfg.branches.find((b) => b.code === code && b.active);
  if (!branch) return { ok: false, error: `“${code.toUpperCase()}” isn't a recognised branch code.` };
  if (serial.length < cfg.serialMin || serial.length > cfg.serialMax)
    return { ok: false, error: `The number after the branch code should have ${cfg.serialMin === cfg.serialMax ? cfg.serialMin : `${cfg.serialMin}–${cfg.serialMax}`} digits.` };
  return { ok: true, data: { value, prefix, year: 2000 + Number(yy), branch, serial } };
}

/** If the email's username is itself a valid admission number, suggest it (the student can change it). */
export function suggestAdmissionNo(email: string, cfg: AdmissionConfig): string | null {
  const local = normaliseEmail(email).split("@")[0] ?? "";
  return parseAdmissionNo(local, cfg).ok ? local : null;
}

export const BRANCH_CODE = /^[a-z]{2,4}$/;
