"use server";

import { createAdminClient } from "../supabase/admin";
import { createClient } from "../supabase/server";
import { friendlyDbError } from "../supabase/errors";

/**
 * Delete a student's account (Admin → Students → Delete).
 *  1. prepare_account_deletion() runs AS THE SIGNED-IN USER, so the database
 *     itself refuses unless they're an admin (and not deleting themselves).
 *     It ends CR access and writes the audit entry.
 *  2. Only then does the server use the secret key to delete the sign-in.
 *     That cascades to the profile, progress and notification rows; bug reports
 *     and the activity log keep a name/email snapshot.
 */
export async function deleteStudentAccount(studentId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = await createClient();
  const { error } = await db.rpc("prepare_account_deletion", { p_student: studentId });
  if (error) return { ok: false, error: friendlyDbError(error) ?? "Couldn't delete the account." };

  const admin = createAdminClient();
  // Remove their private bug screenshots too.
  const { data: files } = await admin.storage.from("bug-attachments").list(studentId);
  if (files?.length) await admin.storage.from("bug-attachments").remove(files.map((f) => `${studentId}/${f.name}`));

  const { error: delErr } = await admin.auth.admin.deleteUser(studentId);
  if (delErr) return { ok: false, error: "The audit entry was saved, but deleting the sign-in failed. Try again." };
  return { ok: true };
}

/** Rejecting a pending registration is the same as deleting the (unused) account. */
export async function rejectRegistration(studentId: string) {
  return deleteStudentAccount(studentId);
}
