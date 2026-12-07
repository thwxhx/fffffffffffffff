/**
 * DESIGN PREVIEW DATA for the admin workspace — Stage 2 only. Delete in Stage 3.
 * Names are generated placeholders, not real students.
 */
import type {
  ActivityLog,
  AdminBugReport,
  AdminClassRequest,
  AdminPromotion,
  AdminStudent,
  AppSettings,
  Batch,
  CrAssignment,
  CrGrant,
} from "../types";
import { DEFAULT_ADMISSION_CONFIG } from "../admission";
import { previewCrAssignments, previewRoster } from "./cr";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (now: Date, ms: number) => new Date(now.getTime() - ms).toISOString();

export const PREVIEW_BATCHES: Batch[] = [
  { id: "b-dsa", code: "DSA", label: "DS-A", department: "Data Science", admissionYear: 2026, namePattern: "S{sem}DSA", maxSemesters: 8, semester: 1, academicYear: "2026–27" },
  { id: "b-dsb", code: "DSB", label: "DS-B", department: "Data Science", admissionYear: 2026, namePattern: "S{sem}DSB", maxSemesters: 8, semester: 1, academicYear: "2026–27" },
  { id: "b-csa", code: "CSA", label: "CS-A", department: "Computer Science", admissionYear: 2025, namePattern: "S{sem}CSA", maxSemesters: 8, semester: 3, academicYear: "2026–27" },
];

export { className } from "../class-name";

const NAMES = ["Aaron Paul", "Bhavya S", "Chris Mathew", "Deepa R", "Ebin Joseph", "Fida Rahman", "Gopika Nair", "Hari Krishnan", "Ishaan Menon", "Jaseela K", "Kiran P", "Liya George"];

export function previewAdminStudents(now: Date): AdminStudent[] {
  const dsb: AdminStudent[] = previewRoster().map((s, i) => ({
    id: s.id,
    fullName: s.fullName,
    email: s.email,
    admissionNo: `b26co${String(s.rollNo + 100).padStart(3, "0")}`,
    rollNo: s.rollNo,
    batchId: "b-dsb",
    status: "active",
    role: s.id === "preview-student" ? "admin" : "student",
    createdAt: ago(now, (30 - (i % 20)) * DAY),
  }));
  const other = (batchId: string, prefix: string, n: number, offset: number): AdminStudent[] =>
    Array.from({ length: n }, (_, i) => ({
      id: `${batchId}-${i + 1}`,
      fullName: NAMES[(i + offset) % NAMES.length],
      email: `${prefix}${String(i + 1).padStart(3, "0")}@mace.ac.in`,
      admissionNo: i % 4 === 3 ? null : `${prefix}${String(i + 1).padStart(3, "0")}`,
      rollNo: i + 1,
      batchId,
      status: "active",
      role: "student",
      createdAt: ago(now, (40 - i) * DAY),
    }));
  const pending: AdminStudent[] = [
    { id: "pend-1", fullName: "Nivin Thomas", email: "nivin.thomas@mace.ac.in", admissionNo: "b26co163", rollNo: 63, batchId: "b-dsb", status: "pending", role: "student", createdAt: ago(now, 5 * HOUR) },
    { id: "pend-2", fullName: "Shifa Rahim", email: "b26co212@mace.ac.in", admissionNo: null, rollNo: 12, batchId: "b-dsa", status: "pending", role: "student", createdAt: ago(now, 20 * HOUR) },
  ];
  return [...dsb, ...other("b-dsa", "b26co2", 12, 0), ...other("b-csa", "b25cs", 10, 5), ...pending];
}

export function previewGrants(now: Date): CrGrant[] {
  return [
    { id: "g1", userId: "st-7", batchId: "b-dsb", canViewIndividual: true, grantedAt: ago(now, 25 * DAY), grantedBy: "Admin" },
    { id: "g2", userId: "b-dsa-3", batchId: "b-dsa", canViewIndividual: false, grantedAt: ago(now, 20 * DAY), grantedBy: "Admin" },
    { id: "g3", userId: "b-csa-2", batchId: "b-csa", canViewIndividual: true, grantedAt: ago(now, 300 * DAY), grantedBy: "Admin" },
  ];
}

/** Assignments across every class, each tagged with its batch. */
export function previewAllAssignments(now: Date): (CrAssignment & { batchId: string; createdBy: string; deletedAt: string | null })[] {
  const dsb = previewCrAssignments(now).map((a) => ({ ...a, batchId: "b-dsb", createdBy: "Class Rep (DS-B)", deletedAt: null }));
  const dsa = previewCrAssignments(now)
    .slice(0, 3)
    .map((a) => ({ ...a, id: `dsa-${a.id}`, batchId: "b-dsa", createdBy: "Class Rep (DS-A)", completions: {}, deletedAt: null }));
  const spam = { ...dsa[0], id: "dsa-bad", title: "test test ignore", description: "asdf", batchId: "b-dsa", createdBy: "Class Rep (DS-A)", deletedAt: null };
  return [...dsb, ...dsa, spam];
}

export function previewRequests(now: Date): AdminClassRequest[] {
  return [
    { id: "cq1", studentId: "st-19", fromBatchId: "b-dsb", toBatchId: "b-dsa", reason: "I picked DS-B by mistake while signing up. My timetable is DS-A.", status: "pending", adminResponse: null, createdAt: ago(now, 3 * HOUR), reviewedAt: null },
    { id: "cq2", studentId: "b-dsa-5", fromBatchId: "b-dsa", toBatchId: "b-dsb", reason: null, status: "pending", adminResponse: null, createdAt: ago(now, 26 * HOUR), reviewedAt: null },
    { id: "cq3", studentId: "st-30", fromBatchId: "b-dsa", toBatchId: "b-dsb", reason: "Wrong class at signup", status: "approved", adminResponse: "Moved you to DS-B.", createdAt: ago(now, 12 * DAY), reviewedAt: ago(now, 11 * DAY) },
  ];
}

export function previewAdminBugs(now: Date): AdminBugReport[] {
  return [
    { id: "r2", studentId: "st-14", reporterName: "Ananya K", reporterEmail: "b26co114@mace.ac.in", reporterClass: "S1DSB", title: "Tick doesn't save on my phone", description: "I tick an assignment on Chrome (Android) and after refreshing it shows as pending again.", attachmentName: "screenshot.png", status: "pending", adminNote: null, createdAt: ago(now, 2 * HOUR) },
    { id: "r3", studentId: "b-dsa-8", reporterName: "Hari Krishnan", reporterEmail: "b26co208@mace.ac.in", reporterClass: "S1DSA", title: "Notes link opens a login page", description: "Module 2 notes ask me to sign in to Google Drive.", attachmentName: null, status: "reviewing", adminNote: "Asked the CR to change the Drive sharing setting.", createdAt: ago(now, 2 * DAY) },
    { id: "r1", studentId: "preview-student", reporterName: "Fathima Noor", reporterEmail: "b26co141@mace.ac.in", reporterClass: "S1DSB", title: "Calendar showed the wrong month after midnight", description: "Opened the calendar at 12:05 AM and it still showed the old month.", attachmentName: null, status: "resolved", adminNote: "Fixed. Thanks for reporting!", createdAt: ago(now, 9 * DAY) },
  ];
}

export function previewLogs(now: Date): ActivityLog[] {
  return [
    { id: "l1", actor: "Class Rep (DS-B)", action: "assignment.create", summary: "Published “Mini project proposal” to 28 students in S1DSB", at: ago(now, 4 * HOUR) },
    { id: "l2", actor: "Class Rep (DS-B)", action: "notification.send", summary: "Sent “Reminder: Assignment 2 – Wave optics problems” to 18 students", at: ago(now, 1 * HOUR) },
    { id: "l3", actor: "Ananya K", action: "bug.report", summary: "Reported “Tick doesn't save on my phone”", at: ago(now, 2 * HOUR) },
    { id: "l4", actor: "Admin", action: "cr.grant", summary: "Granted CR access to Amal K for S1DSB", at: ago(now, 25 * DAY) },
    { id: "l5", actor: "Admin", action: "class.approve", summary: "Moved Riya P from S1DSA to S1DSB (request approved)", at: ago(now, 11 * DAY) },
  ];
}

export const PREVIEW_ADMIN_PROMOTIONS = (now: Date): AdminPromotion[] => [
  { id: "p1", batchId: "b-csa", fromName: "S2CSA", toName: "S3CSA", fromSemester: 2, toSemester: 3, studentCount: 10, by: "CS-A Class Rep", at: ago(now, 120 * DAY), revertedAt: null },
  { id: "p0", batchId: "b-csa", fromName: "S1CSA", toName: "S2CSA", fromSemester: 1, toSemester: 2, studentCount: 10, by: "Admin", at: ago(now, 300 * DAY), revertedAt: null },
];

export const PREVIEW_SETTINGS: AppSettings = {
  requireApproval: false,
  emailDomain: "mace.ac.in",
  admission: DEFAULT_ADMISSION_CONFIG,
  adminInstagram: "thwaaahha",
  timezone: "Asia/Kolkata",
};
