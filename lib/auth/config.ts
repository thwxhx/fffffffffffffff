import "server-only";
import { DEFAULT_ADMISSION_CONFIG, DEFAULT_EMAIL_DOMAIN, type AdmissionConfig } from "../admission";
import { isSupabaseConfigured } from "../supabase/env";
import { createClient } from "../supabase/server";

export interface SignupClass {
  batchId: string;
  name: string; // current class name, e.g. "S1DSB"
  department: string;
}

export interface AuthConfig {
  emailDomain: string;
  requireApproval: boolean;
  admission: AdmissionConfig;
  classes: SignupClass[];
  /** True only in local development before Supabase is connected (see lib/auth/preview.ts). */
  preview: boolean;
}

/**
 * Public sign-up settings: allowed email domain, admission-number rules and the
 * class list. Read through the `public_signup_config()` database function, which
 * exposes only these non-sensitive values to signed-out visitors.
 */
export async function getAuthConfig(): Promise<AuthConfig> {
  if (!isSupabaseConfigured()) {
    if (process.env.NODE_ENV === "production") throw new Error("Supabase is not configured. Set the environment variables (see docs/stage3-checklist.md).");
    const { PREVIEW_BATCHES, className } = await import("../preview/admin");
    return {
      emailDomain: DEFAULT_EMAIL_DOMAIN,
      requireApproval: false,
      admission: DEFAULT_ADMISSION_CONFIG,
      classes: PREVIEW_BATCHES.map((b) => ({ batchId: b.id, name: className(b), department: b.department })),
      preview: true,
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("public_signup_config");
  if (error || !data) throw new Error(`Couldn't load sign-up settings: ${error?.message ?? "no data"}`);
  const d = data as {
    email_domain: string;
    require_approval: boolean;
    admission_prefixes: string[];
    admission_serial_min: number;
    admission_serial_max: number;
    branches: { code: string; name: string; active: boolean }[];
    classes: { batch_id: string; name: string; department: string }[];
  };
  return {
    emailDomain: d.email_domain,
    requireApproval: d.require_approval,
    admission: { prefixes: d.admission_prefixes, serialMin: d.admission_serial_min, serialMax: d.admission_serial_max, branches: d.branches },
    classes: d.classes.map((c) => ({ batchId: c.batch_id, name: c.name, department: c.department })),
    preview: false,
  };
}
