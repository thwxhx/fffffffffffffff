"use client";

import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Live updates (Realtime). Supabase checks each table's RLS before sending a
 * change, so a student only hears about rows they may see. On any event, the
 * app re-fetches through the normal protected queries (it never trusts the
 * event payload). Tables are added to the publication in …_storage_realtime.sql.
 *
 * Usage (inside a store's useEffect):
 *   return subscribeStudent(supabase, userId, () => router.refresh());
 */
export function subscribeStudent(db: SupabaseClient, userId: string, onChange: () => void) {
  const ch = db
    .channel(`student:${userId}`)
    .on("postgres_changes", { event: "*", schema: "public", table: "assignments" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "assignment_progress", filter: `student_id=eq.${userId}` }, onChange)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notification_recipients", filter: `recipient_id=eq.${userId}` }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "notes" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "note_modules" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "subjects" }, onChange)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}` }, onChange) // moved class, approved…
    .on("postgres_changes", { event: "*", schema: "public", table: "class_reps", filter: `user_id=eq.${userId}` }, onChange) // CR granted/revoked
    .subscribe();
  return () => {
    void db.removeChannel(ch);
  };
}

/** Platform settings (meme levels, avatars, contact link) for everyone. */
export function subscribePlatform(db: SupabaseClient, onChange: () => void) {
  const ch = db
    .channel("platform")
    .on("postgres_changes", { event: "*", schema: "public", table: "app_settings" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "meme_levels" }, onChange)
    .on("postgres_changes", { event: "*", schema: "public", table: "cr_avatars" }, onChange)
    .subscribe();
  return () => {
    void db.removeChannel(ch);
  };
}
