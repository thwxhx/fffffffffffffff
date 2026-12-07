import type { AdmissionConfig } from "./admission";

/** Domain types shared by the UI. Mirrors the Stage 1 schema (docs/architecture.md §4). */

export type Role = "student" | "admin";
export type Priority = "normal" | "important" | "urgent";
export type Category = "assignment" | "tutorial" | "homework" | "self_study" | "lab" | "other";
export type ProgressStatus = "pending" | "completed";

export const CATEGORY_LABEL: Record<Category, string> = {
  assignment: "Assignment",
  tutorial: "Tutorial",
  homework: "Homework",
  self_study: "Self study",
  lab: "Lab work",
  other: "Other",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  normal: "Normal",
  important: "Important",
  urgent: "Urgent",
};

export interface Subject {
  id: string;
  name: string;
  code: string;
}

/** An assignment as one student sees it: the shared fields plus their own progress. */
export interface StudentAssignment {
  id: string;
  title: string;
  description: string | null;
  subject: Subject;
  category: Category;
  priority: Priority;
  assignedOn: string; // ISO date
  dueAt: string; // ISO timestamp
  facultyName: string | null;
  attachmentUrl: string | null;
  status: ProgressStatus;
  completedAt: string | null;
  version: number;
}

export interface Viewer {
  id: string;
  fullName: string;
  email: string;
  admissionNo: string | null; // separate from email and roll number
  rollNo: number | null;
  className: string; // e.g. "S1DSB", always from the database
  role: Role;
  isCr: boolean;
}

export type ActivityKind = "completed" | "announcement" | "reminder" | "deadline" | "new_assignment";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  text: string;
  at: string;
}

export interface NotificationSummary {
  unread: number;
}

export type NotificationType =
  | "assignment_new"
  | "assignment_updated"
  | "deadline_changed"
  | "due_tomorrow"
  | "reminder"
  | "announcement"
  | "class_change"
  | "bug_update"
  | "system";

/** One notification as its recipient sees it (message + their own read state). */
export interface NotificationItem {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  priority: Priority;
  senderName: string | null; // null = system
  senderIsCr: boolean;
  /** The CR grant that sent it (for the admin-uploaded notification avatar). */
  senderGrantId: string | null;
  assignmentId: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface Note {
  id: string;
  title: string;
  description: string | null;
  driveUrl: string;
}

export interface NoteModule {
  id: string;
  name: string;
  notes: Note[];
}

export interface SubjectNotes {
  subject: Subject;
  modules: NoteModule[];
}

export interface ClassOption {
  batchId: string;
  name: string; // current term display name, e.g. "S1DSB"
  department: string;
}

export type RequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface ClassChangeRequest {
  id: string;
  toClass: string;
  reason: string | null;
  status: RequestStatus;
  adminResponse: string | null;
  createdAt: string;
}

export type BugStatus = "pending" | "reviewing" | "resolved" | "rejected";

export interface BugReport {
  id: string;
  title: string;
  description: string;
  attachmentName: string | null;
  status: BugStatus;
  adminNote: string | null;
  createdAt: string;
}

/** A student in the CR's class, as the recipient picker and progress views see them. */
export interface RosterStudent {
  id: string;
  fullName: string;
  rollNo: number;
  email: string;
}

export type Audience = "class" | "selected";

/** An assignment as its CR manages it, with class-level progress. */
export interface CrAssignment {
  id: string;
  title: string;
  description: string | null;
  subjectId: string;
  category: Category;
  priority: Priority;
  assignedOn: string; // YYYY-MM-DD
  dueAt: string;
  attachmentUrl: string | null;
  facultyName: string | null;
  audience: Audience;
  recipientIds: string[]; // only for "selected"
  createdAt: string;
  updatedAt: string;
  /** studentId -> completedAt. Filled only with rows the CR may see (admin permission). */
  completions: Record<string, string>;
  /** Class totals from assignment_stats(); used when individual rows aren't visible. */
  stats?: { eligible: number; completed: number; missed: number; late: number };
}

export interface SentNotification {
  id: string;
  title: string;
  body: string;
  priority: Priority;
  recipientCount: number;
  audienceLabel: string;
  createdAt: string;
}

export interface TermInfo {
  className: string; // "S1DSB"
  batchLabel: string; // "DS-B"
  semester: number;
  maxSemesters: number;
  namePattern: string; // "S{sem}DSB"
  academicYear: string;
}

export interface PromotionRecord {
  id: string;
  fromName: string;
  toName: string;
  studentCount: number;
  by: string;
  at: string;
}

/* ---------- Admin ---------- */

export type AccountStatus = "active" | "pending" | "suspended";

export interface Batch {
  id: string;
  code: string; // "DSB"
  label: string; // "DS-B"
  department: string;
  admissionYear: number;
  namePattern: string; // "S{sem}DSB"
  maxSemesters: number;
  semester: number; // current
  academicYear: string;
}

export interface AdminStudent {
  id: string;
  fullName: string;
  email: string;
  admissionNo: string | null;
  rollNo: number | null;
  batchId: string;
  status: AccountStatus;
  role: Role;
  createdAt: string;
}

export interface CrGrant {
  id: string;
  userId: string;
  batchId: string;
  canViewIndividual: boolean;
  grantedAt: string;
  grantedBy: string;
}

export interface AdminClassRequest {
  id: string;
  studentId: string;
  fromBatchId: string;
  toBatchId: string;
  reason: string | null;
  status: RequestStatus;
  adminResponse: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminBugReport extends BugReport {
  studentId: string | null;
  reporterName: string;
  reporterEmail: string;
  reporterClass: string;
}

export interface ActivityLog {
  id: string;
  actor: string; // name snapshot, kept even if the account is deleted
  action: string; // e.g. "cr.grant"
  summary: string;
  at: string;
}

export interface AdminPromotion {
  id: string;
  batchId: string;
  fromName: string;
  toName: string;
  fromSemester: number;
  toSemester: number;
  studentCount: number;
  by: string;
  at: string;
  revertedAt: string | null;
}

export interface AppSettings {
  requireApproval: boolean;
  emailDomain: string;
  admission: AdmissionConfig;
  adminInstagram: string;
  timezone: string;
}

export interface CrAvatar {
  grantId: string;
  dataUrl: string; // Stage 3: path in the private cr-avatars bucket
  fileName: string;
  updatedAt: string;
}
