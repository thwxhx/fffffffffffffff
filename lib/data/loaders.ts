import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NotesState, PastTerm } from "@/components/student/student-data";
import type { CrAvatar, NotificationItem, StudentAssignment, Subject, Viewer } from "../types";
import { createClient } from "../supabase/server";
import { signedUrls } from "../supabase/storage";
import {
  toAdminBug, toAdminStudent, toBatch, toBug, toClassRequest, toCrAssignment, toGrant, toLog, toMemeLevel, toMemeSettings,
  toNotesState, toNotification, toPromotion, toRosterStudent, toSettings, toStudentAssignment, toSubject,
  type AssignmentRow, type BatchRow, type ModuleRow, type NotificationRow, type ProfileRow, type ProgressRow, type SettingsRow, type TermRow,
} from "./mappers";

/**
 * Server-side data loading for each workspace, through the signed-in user's
 * session (so RLS decides what comes back). These replace the preview data that
 * the stores start with today — see docs/backend-integration.md for wiring.
 *
 * Status: written against the migrations; not yet exercised against a live
 * Supabase project.
 */

const ASSIGNMENT_COLS = "id, term_id, subject_id, title, description, category, priority, audience, assigned_on, due_at, attachment_url, faculty_name, created_at, updated_at, deleted_at";
const PROFILE_COLS = "id, email, full_name, admission_no, roll_no, batch_id, role, status, created_at";

function must<T>(r: { data: T | null; error: { message: string } | null }, what: string): T {
  if (r.error) throw new Error(`Couldn't load ${what}: ${r.error.message}`);
  return r.data as T;
}

export async function currentClassName(db: SupabaseClient, batchId: string) {
  const { data: b } = await db.from("batches").select("current_term_id").eq("id", batchId).maybeSingle();
  if (!b?.current_term_id) return "";
  const { data: t } = await db.from("terms").select("display_name").eq("id", b.current_term_id).maybeSingle();
  return t?.display_name ?? "";
}

/** The signed-in person, or null when signed out. `status` lets the layout send pending/suspended users away. */
export async function loadViewer(): Promise<(Viewer & { status: string; batchId: string | null; grantId: string | null; theme: string }) | null> {
  const db = await createClient();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return null;
  const p = must(await db.from("profiles").select(`${PROFILE_COLS}, theme`).eq("id", auth.user.id).maybeSingle(), "your profile") as (ProfileRow & { theme: string }) | null;
  if (!p) return null;
  const { data: grant } = p.batch_id
    ? await db.from("class_reps").select("id").eq("user_id", p.id).eq("batch_id", p.batch_id).is("revoked_at", null).maybeSingle()
    : { data: null };
  return {
    id: p.id, fullName: p.full_name, email: p.email, admissionNo: p.admission_no, rollNo: p.roll_no,
    className: p.batch_id ? await currentClassName(db, p.batch_id) : "", role: p.role, isCr: !!grant,
    status: p.status, batchId: p.batch_id, grantId: grant?.id ?? null, theme: p.theme,
  };
}

/** Platform settings everyone reads (Admin → Settings), with signed URLs for images. */
export async function loadPlatform() {
  const db = await createClient();
  const settings = must(await db.from("app_settings").select("*").eq("id", 1).single(), "settings") as SettingsRow;
  const branches = must(await db.from("branches").select("code, name, active").order("code"), "branches") as { code: string; name: string; active: boolean }[];
  const levels = must(await db.from("meme_levels").select("id, min_pending, max_pending, label, image_path, is_default, position").order("position"), "meme levels") as
    { id: string; min_pending: number; max_pending: number | null; label: string; image_path: string | null; is_default: boolean }[];
  const avatars = must(await db.from("cr_avatars").select("class_rep_id, image_path, updated_at"), "CR avatars") as { class_rep_id: string; image_path: string; updated_at: string }[];

  const memeUrls = await signedUrls(db, "memes", levels.map((l) => l.image_path).filter((x): x is string => !!x));
  const avatarUrls = await signedUrls(db, "cr-avatars", avatars.map((a) => a.image_path));
  return {
    settings: toSettings(settings, branches),
    memeSettings: toMemeSettings(settings),
    memeLevels: levels.map((l) => toMemeLevel(l, l.image_path ? memeUrls[l.image_path] ?? null : null)),
    avatars: avatars.map((a): CrAvatar => ({ grantId: a.class_rep_id, dataUrl: avatarUrls[a.image_path] ?? "", fileName: a.image_path.split("/").pop() ?? "", updatedAt: a.updated_at })),
  };
}

/** Everything the student workspace shows: own assignments + progress, notifications, notes, history, bug reports. */
export async function loadStudentData(viewer: { id: string; batchId: string | null }) {
  const db = await createClient();
  if (!viewer.batchId) return { items: [], notifications: [], subjects: [], notes: { bySubject: {}, extra: [] }, pastTerms: [], bugReports: [] };

  const terms = must(await db.from("terms").select("id, batch_id, semester, academic_year, display_name, status, ended_at").eq("batch_id", viewer.batchId).order("semester"), "semesters") as (TermRow & { ended_at: string | null })[];
  const { data: batch } = await db.from("batches").select("current_term_id").eq("id", viewer.batchId).single();
  const termIds = terms.map((t) => t.id);

  // RLS returns only assignments this student was given.
  const [subjectsR, assignmentsR, progressR, modulesR, notifR, bugsR] = await Promise.all([
    db.from("subjects").select("id, name, code, term_id").in("term_id", termIds),
    db.from("assignments").select(ASSIGNMENT_COLS).in("term_id", termIds).is("deleted_at", null),
    db.from("assignment_progress").select("assignment_id, student_id, status, completed_at, version").eq("student_id", viewer.id),
    db.from("note_modules").select("id, term_id, subject_id, name, position, notes(id, title, description, drive_url, position)").in("term_id", termIds),
    db.from("notification_recipients").select("read_at, notifications(id, type, title, body, priority, sender_label, sender_grant_id, assignment_id, created_at)")
      .eq("recipient_id", viewer.id).order("created_at", { ascending: false }).limit(200),
    db.from("bug_reports").select("id, title, description, attachment_path, status, admin_note, created_at").eq("student_id", viewer.id).order("created_at", { ascending: false }),
  ]);
  const subjects = must(subjectsR, "subjects") as (Subject & { term_id: string })[];
  const assignments = must(assignmentsR, "assignments") as AssignmentRow[];
  const progress = new Map((must(progressR, "progress") as ProgressRow[]).map((p) => [p.assignment_id, p]));
  const modules = must(modulesR, "notes") as (ModuleRow & { term_id: string })[];

  const forTerm = (termId: string) => {
    const subs = subjects.filter((s) => s.term_id === termId);
    const items: StudentAssignment[] = assignments
      .filter((a) => a.term_id === termId)
      .map((a) => toStudentAssignment(a, toSubject(subs.find((s) => s.id === a.subject_id) ?? { id: a.subject_id, name: "Subject", code: "" }), progress.get(a.id)));
    return { subjects: subs.map(toSubject), items, notes: toNotesState(modules.filter((m) => m.term_id === termId)) as NotesState };
  };

  const current = batch?.current_term_id ? forTerm(batch.current_term_id) : { subjects: [], items: [], notes: { bySubject: {}, extra: [] } };
  const pastTerms: PastTerm[] = terms
    .filter((t) => t.id !== batch?.current_term_id)
    .reverse()
    .map((t) => ({ name: t.display_name, archivedAt: t.ended_at ?? new Date().toISOString(), ...forTerm(t.id) }));

  return {
    ...current,
    notifications: (must(notifR, "notifications") as unknown as NotificationRow[]).map(toNotification) as NotificationItem[],
    pastTerms,
    bugReports: (must(bugsR, "bug reports") as Parameters<typeof toBug>[0][]).map(toBug),
  };
}

/** CR workspace for one class: roster, current semester's work with totals, sent notifications, promotions. */
export async function loadCrData(batchId: string, viewerId: string) {
  const db = await createClient();
  const batch = must(await db.from("batches").select("*").eq("id", batchId).single(), "class") as BatchRow;
  const terms = must(await db.from("terms").select("id, batch_id, semester, academic_year, display_name, status").eq("batch_id", batchId), "semesters") as TermRow[];
  const termId = batch.current_term_id!;
  const [rosterR, assignmentsR, recipientsR, progressR, sentR, promosR, grantR] = await Promise.all([
    db.from("profiles").select(PROFILE_COLS).eq("batch_id", batchId).eq("status", "active").order("roll_no"),
    db.from("assignments").select(ASSIGNMENT_COLS).eq("term_id", termId).is("deleted_at", null),
    db.from("assignment_recipients").select("assignment_id, student_id"),
    db.from("assignment_progress").select("assignment_id, student_id, status, completed_at, version"), // empty unless the admin allowed individual view
    db.from("notifications").select("id, title, body, priority, created_at, notification_recipients(count)").eq("sender_id", viewerId).eq("term_id", termId).order("created_at", { ascending: false }),
    db.from("promotions").select("id, from_name, to_name, student_count, initiated_by_label, created_at").eq("batch_id", batchId).is("reverted_at", null).order("created_at", { ascending: false }),
    db.from("class_reps").select("can_view_individual").eq("user_id", viewerId).eq("batch_id", batchId).is("revoked_at", null).maybeSingle(),
  ]);
  const assignments = must(assignmentsR, "assignments") as AssignmentRow[];
  const recipients = must(recipientsR, "recipients") as { assignment_id: string; student_id: string }[];
  const progress = must(progressR, "progress") as ProgressRow[];
  const { data: stats } = await db.rpc("assignment_stats", { p_term: termId });
  const statsBy = new Map(((stats ?? []) as { assignment_id: string; eligible: number; completed: number; missed: number; late: number }[]).map((s) => [s.assignment_id, s]));
  const current = terms.find((t) => t.id === termId)!;

  return {
    term: { className: current.display_name, batchLabel: batch.label, semester: current.semester, maxSemesters: batch.max_semesters, namePattern: batch.name_pattern, academicYear: current.academic_year, termId },
    roster: (must(rosterR, "class list") as ProfileRow[]).map(toRosterStudent),
    canViewIndividual: !!grantR.data?.can_view_individual,
    assignments: assignments.map((a) => {
      const s = statsBy.get(a.id);
      return toCrAssignment(a, recipients.filter((r) => r.assignment_id === a.id).map((r) => r.student_id), progress,
        s ? { eligible: s.eligible, completed: s.completed, missed: s.missed, late: s.late } : undefined);
    }),
    sent: (must(sentR, "sent notifications") as { id: string; title: string; body: string | null; priority: "normal" | "important" | "urgent"; created_at: string; notification_recipients: { count: number }[] }[])
      .map((n) => ({ id: n.id, title: n.title, body: n.body ?? "", priority: n.priority, recipientCount: n.notification_recipients[0]?.count ?? 0,
                     audienceLabel: `${n.notification_recipients[0]?.count ?? 0} students`, createdAt: n.created_at })),
    promotions: (must(promosR, "promotions") as { id: string; from_name: string; to_name: string; student_count: number; initiated_by_label: string; created_at: string }[])
      .map((p) => ({ id: p.id, fromName: p.from_name, toName: p.to_name, studentCount: p.student_count, by: p.initiated_by_label, at: p.created_at })),
  };
}

/** Admin workspace: everything, for every class. */
export async function loadAdminData() {
  const db = await createClient();
  const [batchesR, termsR, profilesR, grantsR, assignmentsR, requestsR, bugsR, logsR, promosR, subjectsR] = await Promise.all([
    db.from("batches").select("*").order("code"),
    db.from("terms").select("id, batch_id, semester, academic_year, display_name, status"),
    db.from("profiles").select(PROFILE_COLS).order("roll_no"),
    db.from("class_reps").select("id, user_id, batch_id, can_view_individual, granted_at").is("revoked_at", null),
    db.from("assignments").select(`${ASSIGNMENT_COLS}, created_by`),
    db.from("class_change_requests").select("*").order("created_at", { ascending: false }),
    db.from("bug_reports").select("*").order("created_at", { ascending: false }),
    db.from("activity_logs").select("id, actor_label, action, summary, created_at").order("created_at", { ascending: false }).limit(300),
    db.from("promotions").select("*").order("created_at", { ascending: false }),
    db.from("subjects").select("id, name, code, term_id"),
  ]);
  const batches = must(batchesR, "classes") as BatchRow[];
  const terms = must(termsR, "semesters") as TermRow[];
  const profiles = must(profilesR, "students") as ProfileRow[];
  const nameOf = new Map(profiles.map((p) => [p.id, p.full_name]));
  const termBatch = new Map(terms.map((t) => [t.id, t.batch_id]));
  const subjects = must(subjectsR, "subjects") as (Subject & { term_id: string })[];
  const currentTerm = new Map(batches.map((b) => [b.id, b.current_term_id]));

  return {
    batches: batches.map((b) => toBatch(b, terms)),
    students: profiles.map(toAdminStudent),
    grants: (must(grantsR, "class reps") as { id: string; user_id: string; batch_id: string; can_view_individual: boolean; granted_at: string }[]).map((g) => toGrant(g)),
    assignments: (must(assignmentsR, "assignments") as (AssignmentRow & { created_by: string | null })[]).map((a) => ({
      ...toCrAssignment(a, [], []), batchId: termBatch.get(a.term_id) ?? "", createdBy: (a.created_by && nameOf.get(a.created_by)) || "Former CR", deletedAt: a.deleted_at ?? null,
    })),
    requests: (must(requestsR, "requests") as Parameters<typeof toClassRequest>[0][]).map(toClassRequest),
    bugs: (must(bugsR, "bug reports") as Parameters<typeof toAdminBug>[0][]).map(toAdminBug),
    logs: (must(logsR, "activity") as Parameters<typeof toLog>[0][]).map(toLog),
    promotions: (must(promosR, "promotions") as Parameters<typeof toPromotion>[0][]).map(toPromotion),
    subjectsByBatch: Object.fromEntries(batches.map((b) => [b.id, subjects.filter((s) => s.term_id === currentTerm.get(b.id)).map(toSubject)])),
  };
}
