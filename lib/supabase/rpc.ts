/**
 * Typed wrappers for every database function in supabase/migrations/…_functions.sql.
 * Works with the server client (lib/supabase/server.ts) or the browser client
 * (lib/supabase/client.ts); either way the call runs as the signed-in user and the
 * function re-checks their rights. Each wrapper returns { data, error } where error
 * is already a readable message (see friendlyDbError).
 *
 * Status: written against the migrations and their tests; not yet called by the
 * screens (they still use preview stores). See docs/backend-integration.md.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountStatus, BugStatus, Category, Priority } from "../types";
import { friendlyDbError } from "./errors";

type Result<T> = { data: T | null; error: string | null };

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<Result<T>> {
  const { data, error } = await db.rpc(fn, args);
  return { data: (data as T) ?? null, error: friendlyDbError(error) };
}

export interface AssignmentInput {
  subject_id: string;
  title: string;
  description?: string | null;
  category: Category;
  priority: Priority;
  audience: "class" | "selected";
  assigned_on: string; // YYYY-MM-DD
  due_at: string; // ISO timestamp
  attachment_url?: string | null;
  faculty_name?: string | null;
}

export type CompletionResult = {
  result: "ok" | "needs_confirmation" | "conflict";
  status: "pending" | "completed";
  completed_at: string | null;
  version: number;
};

export const rpc = {
  // ----- signed out (sign-up page) -----
  publicSignupConfig: (db: SupabaseClient) => call<Record<string, unknown>>(db, "public_signup_config"),

  // ----- students -----
  updateMyProfile: (db: SupabaseClient, fullName: string, rollNo: number) =>
    call<null>(db, "update_my_profile", { p_full_name: fullName, p_roll_no: rollNo }),
  setMyTheme: (db: SupabaseClient, theme: "light" | "dark" | "system") => call<null>(db, "set_my_theme", { p_theme: theme }),
  setCompletion: (db: SupabaseClient, assignmentId: string, done: boolean, confirmed = false, expectedVersion: number | null = null) =>
    call<CompletionResult>(db, "set_completion", { p_assignment: assignmentId, p_done: done, p_confirmed: confirmed, p_expected_version: expectedVersion }),
  markNotificationsRead: (db: SupabaseClient, ids: string[] | null = null) => call<number>(db, "mark_notifications_read", { p_ids: ids }),
  requestClassChange: (db: SupabaseClient, toBatchId: string, reason: string | null) =>
    call<string>(db, "request_class_change", { p_to_batch: toBatchId, p_reason: reason }),
  cancelClassChange: (db: SupabaseClient, requestId: string) => call<null>(db, "cancel_class_change", { p_request: requestId }),
  reportBug: (db: SupabaseClient, title: string, description: string, attachmentPath: string | null) =>
    call<string>(db, "report_bug", { p_title: title, p_description: description, p_attachment_path: attachmentPath }),

  // ----- class reps (and admins) -----
  publishAssignment: (db: SupabaseClient, batchId: string, data: AssignmentInput, recipientIds: string[] | null) =>
    call<string>(db, "publish_assignment", { p_batch: batchId, p_data: data, p_recipient_ids: recipientIds }),
  updateAssignment: (db: SupabaseClient, assignmentId: string, data: Partial<AssignmentInput>, recipientIds: string[] | null) =>
    call<null>(db, "update_assignment", { p_assignment: assignmentId, p_data: data, p_recipient_ids: recipientIds }),
  deleteAssignment: (db: SupabaseClient, assignmentId: string) => call<null>(db, "delete_assignment", { p_assignment: assignmentId }),
  sendNotification: (db: SupabaseClient, a: { batchId: string; title: string; body: string; priority: Priority; recipientIds: string[] | null; type?: "announcement" | "reminder"; assignmentId?: string | null }) =>
    call<number>(db, "send_notification", {
      p_batch: a.batchId, p_title: a.title, p_body: a.body, p_priority: a.priority,
      p_recipient_ids: a.recipientIds, p_type: a.type ?? "announcement", p_assignment: a.assignmentId ?? null,
    }),
  assignmentStats: async (db: SupabaseClient, termId: string) => {
    const { data, error } = await db.rpc("assignment_stats", { p_term: termId });
    return {
      data: (data as { assignment_id: string; eligible: number; completed: number; missed: number; late: number }[] | null) ?? null,
      error: friendlyDbError(error),
    };
  },
  promoteBatch: (db: SupabaseClient, batchId: string, expectedTermId: string, academicYear: string | null = null) =>
    call<{ promotion_id: string; from: string; to: string; student_count: number; term_id: string }>(db, "promote_batch", {
      p_batch: batchId, p_expected_term: expectedTermId, p_academic_year: academicYear,
    }),

  // ----- admins -----
  restoreAssignment: (db: SupabaseClient, assignmentId: string) => call<null>(db, "restore_assignment", { p_assignment: assignmentId }),
  revertPromotion: (db: SupabaseClient, promotionId: string) => call<null>(db, "revert_promotion", { p_promotion: promotionId }),
  createBatch: (db: SupabaseClient, b: { code: string; label: string; department: string; admissionYear: number; namePattern: string; maxSemesters: number; academicYear: string }) =>
    call<string>(db, "admin_create_batch", {
      p_code: b.code, p_label: b.label, p_department: b.department, p_admission_year: b.admissionYear,
      p_name_pattern: b.namePattern, p_max_semesters: b.maxSemesters, p_academic_year: b.academicYear,
    }),
  updateStudent: (db: SupabaseClient, studentId: string, fullName: string, rollNo: number | null, admissionNo: string | null) =>
    call<null>(db, "admin_update_student", { p_student: studentId, p_full_name: fullName, p_roll_no: rollNo, p_admission_no: admissionNo }),
  moveStudent: (db: SupabaseClient, studentId: string, toBatchId: string, rollNo: number | null) =>
    call<null>(db, "admin_move_student", { p_student: studentId, p_to_batch: toBatchId, p_roll_no: rollNo }),
  decideClassChange: (db: SupabaseClient, requestId: string, approve: boolean, response: string | null, newRoll: number | null) =>
    call<null>(db, "decide_class_change", { p_request: requestId, p_approve: approve, p_response: response, p_new_roll: newRoll }),
  setAccountStatus: (db: SupabaseClient, studentId: string, status: AccountStatus) =>
    call<null>(db, "set_account_status", { p_student: studentId, p_status: status }),
  grantCr: (db: SupabaseClient, userId: string) => call<string>(db, "grant_cr", { p_user: userId }),
  revokeCr: (db: SupabaseClient, grantId: string) => call<null>(db, "revoke_cr", { p_grant: grantId }),
  setCrIndividualAccess: (db: SupabaseClient, grantId: string, value: boolean) =>
    call<null>(db, "set_cr_individual_access", { p_grant: grantId, p_value: value }),
  updateBug: (db: SupabaseClient, bugId: string, status: BugStatus, note: string | null) =>
    call<null>(db, "update_bug", { p_bug: bugId, p_status: status, p_note: note }),
  notifyStudent: (db: SupabaseClient, studentId: string, title: string, body: string) =>
    call<null>(db, "admin_notify_student", { p_student: studentId, p_title: title, p_body: body }),
  prepareAccountDeletion: (db: SupabaseClient, studentId: string) => call<string>(db, "prepare_account_deletion", { p_student: studentId }),
};
