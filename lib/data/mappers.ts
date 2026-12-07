/**
 * Database rows → the types the screens already use (lib/types.ts).
 * Pure functions, unit-tested in tests/data/mappers.test.ts.
 */
import type { MemeLevel, MemeSettings } from "../meme";
import type {
  ActivityLog, AdminBugReport, AdminClassRequest, AdminPromotion, AdminStudent, AppSettings, Batch, BugReport,
  ClassChangeRequest, CrAssignment, CrGrant, Note, NoteModule, NotificationItem, RosterStudent, StudentAssignment, Subject,
} from "../types";

/* ---------- Row shapes (columns selected by lib/data/loaders.ts) ---------- */
export interface SubjectRow { id: string; name: string; code: string; term_id?: string }
export interface AssignmentRow {
  id: string; term_id: string; subject_id: string; title: string; description: string | null; category: StudentAssignment["category"];
  priority: StudentAssignment["priority"]; audience: "class" | "selected"; assigned_on: string; due_at: string;
  attachment_url: string | null; faculty_name: string | null; created_at: string; updated_at: string; deleted_at?: string | null;
}
export interface ProgressRow { assignment_id: string; student_id: string; status: "pending" | "completed"; completed_at: string | null; version: number }
export interface NotificationRow {
  read_at: string | null;
  notifications: { id: string; type: NotificationItem["type"]; title: string; body: string | null; priority: NotificationItem["priority"];
                   sender_label: string | null; sender_grant_id: string | null; assignment_id: string | null; created_at: string };
}
export interface ModuleRow { id: string; subject_id: string | null; name: string; position: number; notes: { id: string; title: string; description: string | null; drive_url: string; position: number }[] }
export interface ProfileRow {
  id: string; email: string; full_name: string; admission_no: string | null; roll_no: number | null; batch_id: string | null;
  role: "student" | "admin"; status: AccountStatus; created_at: string;
}
type AccountStatus = "pending" | "active" | "suspended";
export interface BatchRow { id: string; code: string; label: string; department: string; admission_year: number; name_pattern: string; max_semesters: number; current_term_id: string | null }
export interface TermRow { id: string; batch_id: string; semester: number; academic_year: string; display_name: string; status: "active" | "archived" }
export interface SettingsRow {
  require_approval: boolean; email_domain: string; admission_prefixes: string[]; admission_serial_min: number; admission_serial_max: number;
  admin_instagram: string; timezone: string; meme_enabled: boolean; meme_auto_enabled: boolean; meme_auto_threshold: number; meme_auto_window_hours: number;
}

export const toSubject = (r: SubjectRow): Subject => ({ id: r.id, name: r.name, code: r.code });

/** One student's view of an assignment: shared fields + their own progress (no row = pending). */
export function toStudentAssignment(a: AssignmentRow, subject: Subject, progress: ProgressRow | undefined): StudentAssignment {
  return {
    id: a.id, title: a.title, description: a.description, subject, category: a.category, priority: a.priority,
    assignedOn: a.assigned_on, dueAt: a.due_at, facultyName: a.faculty_name, attachmentUrl: a.attachment_url,
    status: progress?.status ?? "pending", completedAt: progress?.completed_at ?? null, version: progress?.version ?? 0,
  };
}

export function toNotification(r: NotificationRow): NotificationItem {
  const n = r.notifications;
  return {
    id: n.id, type: n.type, title: n.title, body: n.body, priority: n.priority,
    senderName: n.sender_label, senderIsCr: !!n.sender_grant_id, senderGrantId: n.sender_grant_id,
    assignmentId: n.assignment_id, createdAt: n.created_at, readAt: r.read_at,
  };
}

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;

export function toNoteModule(m: ModuleRow): NoteModule {
  return {
    id: m.id, name: m.name,
    notes: [...m.notes].sort(byPosition).map((n): Note => ({ id: n.id, title: n.title, description: n.description, driveUrl: n.drive_url })),
  };
}

/** Group modules into the { bySubject, extra } shape used by the Notes screens. */
export function toNotesState(mods: ModuleRow[]) {
  const bySubject: Record<string, NoteModule[]> = {};
  const extra: NoteModule[] = [];
  for (const m of [...mods].sort(byPosition)) {
    if (m.subject_id) (bySubject[m.subject_id] ??= []).push(toNoteModule(m));
    else extra.push(toNoteModule(m));
  }
  return { bySubject, extra };
}

export const toRosterStudent = (p: ProfileRow): RosterStudent => ({ id: p.id, fullName: p.full_name, rollNo: p.roll_no ?? 0, email: p.email });

/**
 * CR view of an assignment. `completions` is filled only from progress rows the CR
 * may see (RLS); when they may not see individuals, pass `stats` from assignment_stats().
 */
export function toCrAssignment(a: AssignmentRow, recipientIds: string[], progress: ProgressRow[], stats?: CrAssignment["stats"]): CrAssignment {
  const completions: Record<string, string> = {};
  for (const p of progress) if (p.assignment_id === a.id && p.status === "completed" && p.completed_at) completions[p.student_id] = p.completed_at;
  return {
    id: a.id, title: a.title, description: a.description, subjectId: a.subject_id, category: a.category, priority: a.priority,
    assignedOn: a.assigned_on, dueAt: a.due_at, attachmentUrl: a.attachment_url, facultyName: a.faculty_name,
    audience: a.audience, recipientIds, createdAt: a.created_at, updatedAt: a.updated_at, completions, stats,
  };
}

export const toAdminStudent = (p: ProfileRow): AdminStudent => ({
  id: p.id, fullName: p.full_name, email: p.email, admissionNo: p.admission_no, rollNo: p.roll_no,
  batchId: p.batch_id ?? "", status: p.status, role: p.role, createdAt: p.created_at,
});

export function toBatch(b: BatchRow, terms: TermRow[]): Batch {
  const current = terms.find((t) => t.id === b.current_term_id);
  return {
    id: b.id, code: b.code, label: b.label, department: b.department, admissionYear: b.admission_year,
    namePattern: b.name_pattern, maxSemesters: b.max_semesters, semester: current?.semester ?? 1, academicYear: current?.academic_year ?? "",
  };
}

export const toGrant = (g: { id: string; user_id: string; batch_id: string; can_view_individual: boolean; granted_at: string; granted_by_label?: string }): CrGrant => ({
  id: g.id, userId: g.user_id, batchId: g.batch_id, canViewIndividual: g.can_view_individual, grantedAt: g.granted_at, grantedBy: g.granted_by_label ?? "Admin",
});

export function toSettings(s: SettingsRow, branches: { code: string; name: string; active: boolean }[]): AppSettings {
  return {
    requireApproval: s.require_approval, emailDomain: s.email_domain, adminInstagram: s.admin_instagram, timezone: s.timezone,
    admission: { prefixes: s.admission_prefixes, serialMin: s.admission_serial_min, serialMax: s.admission_serial_max, branches },
  };
}

export const toMemeSettings = (s: SettingsRow): MemeSettings => ({
  enabled: s.meme_enabled, autoEnabled: s.meme_auto_enabled, autoThreshold: s.meme_auto_threshold, autoWindowHours: s.meme_auto_window_hours,
});

/** imageUrl must already be a signed URL (lib/supabase/storage.ts). */
export const toMemeLevel = (r: { id: string; min_pending: number; max_pending: number | null; label: string; is_default: boolean }, imageUrl: string | null): MemeLevel => ({
  id: r.id, minPending: r.min_pending, maxPending: r.max_pending, label: r.label, imageUrl, isDefault: r.is_default,
});

export const toClassRequest = (r: { id: string; student_id: string; from_batch_id: string | null; to_batch_id: string; reason: string | null; status: AdminClassRequest["status"]; admin_response: string | null; created_at: string; reviewed_at: string | null }): AdminClassRequest => ({
  id: r.id, studentId: r.student_id, fromBatchId: r.from_batch_id ?? "", toBatchId: r.to_batch_id, reason: r.reason,
  status: r.status, adminResponse: r.admin_response, createdAt: r.created_at, reviewedAt: r.reviewed_at,
});

export const toMyClassRequest = (r: { id: string; to_class_name: string; reason: string | null; status: ClassChangeRequest["status"]; admin_response: string | null; created_at: string }): ClassChangeRequest => ({
  id: r.id, toClass: r.to_class_name, reason: r.reason, status: r.status, adminResponse: r.admin_response, createdAt: r.created_at,
});

export const toBug = (b: { id: string; title: string; description: string; attachment_path: string | null; status: BugStatus; admin_note: string | null; created_at: string }): BugReport => ({
  id: b.id, title: b.title, description: b.description, attachmentName: b.attachment_path ? b.attachment_path.split("/").pop() ?? null : null,
  status: b.status, adminNote: b.admin_note, createdAt: b.created_at,
});
type BugStatus = BugReport["status"];

export const toAdminBug = (b: Parameters<typeof toBug>[0] & { student_id: string | null; reporter_name: string; reporter_email: string; reporter_class: string }): AdminBugReport => ({
  ...toBug(b), studentId: b.student_id, reporterName: b.reporter_name, reporterEmail: b.reporter_email, reporterClass: b.reporter_class,
});

export const toLog = (l: { id: number; actor_label: string; action: string; summary: string; created_at: string }): ActivityLog => ({
  id: String(l.id), actor: l.actor_label, action: l.action, summary: l.summary, at: l.created_at,
});

export const toPromotion = (p: { id: string; batch_id: string; from_name: string; to_name: string; from_semester: number; to_semester: number; student_count: number; initiated_by_label: string; created_at: string; reverted_at: string | null }): AdminPromotion => ({
  id: p.id, batchId: p.batch_id, fromName: p.from_name, toName: p.to_name, fromSemester: p.from_semester, toSemester: p.to_semester,
  studentCount: p.student_count, by: p.initiated_by_label, at: p.created_at, revertedAt: p.reverted_at,
});
