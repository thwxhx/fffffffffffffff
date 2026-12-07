import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./env";

/**
 * Privileged client using the SECRET key. It bypasses Row Level Security, so:
 *  - it only exists on the server ("server-only" makes importing it from the browser a build error)
 *  - it's only used for narrow, already-validated jobs (sign-up pre-checks, rate limits, deleting accounts).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!SUPABASE_URL || !key) throw new Error("SUPABASE_SECRET_KEY is not set on the server.");
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
