"use client";

import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./env";

/**
 * Supabase client for Client Components: Realtime subscriptions, file uploads
 * and calling database functions as the signed-in user (RLS applies).
 */
let browserClient: ReturnType<typeof createBrowserClient> | null = null;
export function createClient() {
  browserClient ??= createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  return browserClient;
}
