/**
 * DESIGN PREVIEW DATA — Stage 2 only.
 *
 * Used solely while Supabase isn't connected, so the UI can be reviewed.
 * Every screen that uses this shows a "Design preview" banner.
 * Stage 3 replaces these calls with real queries; delete this folder then.
 */
import type { MemeLevel } from "../meme";
import type {
  BugReport,
  ClassOption,
  NotificationItem,
  StudentAssignment,
  Subject,
  SubjectNotes,
  Viewer,
} from "../types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

const subjects: Record<string, Subject> = {
  math: { id: "s-math", name: "Engineering Mathematics", code: "MAT101" },
  phy: { id: "s-phy", name: "Engineering Physics", code: "PHY101" },
  prog: { id: "s-prog", name: "Programming in C", code: "CST101" },
  ds: { id: "s-ds", name: "Intro to Data Science", code: "DST101" },
  eg: { id: "s-eg", name: "Engineering Graphics", code: "EST110" },
};

export const PREVIEW_SUBJECTS = Object.values(subjects);

/** Deadline at local 11:59 PM, `days` from today. */
function endOfDay(now: Date, days: number) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 23, 59).toISOString();
}
const ago = (now: Date, ms: number) => new Date(now.getTime() - ms).toISOString();

export function previewViewer(): Viewer {
  return {
    id: "preview-student",
    fullName: "Fathima Noor",
    email: "b26co141@mace.ac.in",
    admissionNo: "b26co141",
    rollNo: 41,
    className: "S1DSB",
    role: "student",
    isCr: false,
  };
}

export function previewAssignments(now: Date): StudentAssignment[] {
  const base = {
    description: null,
    facultyName: null,
    attachmentUrl: null,
    version: 1,
    assignedOn: ago(now, 5 * DAY).slice(0, 10),
  };
  return [
    {
      ...base, id: "a1", title: "Tutorial 3 – Partial differentiation", subject: subjects.math, category: "tutorial", priority: "normal",
      dueAt: endOfDay(now, 0), status: "pending", completedAt: null, facultyName: "Dr. Faculty Name",
      description: "Solve questions 1 to 12 from the tutorial sheet. Show every step; final answers alone won't be accepted.\n\nSubmit in the tutorial notebook.",
    },
    {
      ...base, id: "a2", title: "Lab record – Arrays and pointers", subject: subjects.prog, category: "lab", priority: "important",
      dueAt: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 17, 0).toISOString(), status: "pending", completedAt: null,
      description: "Write up experiments 4–6 with algorithm, program and sample output.",
      attachmentUrl: "https://drive.google.com/file/d/preview/view",
    },
    {
      ...base, id: "a3", title: "Assignment 2 – Wave optics problems", subject: subjects.phy, category: "assignment", priority: "urgent",
      dueAt: endOfDay(now, -1), status: "pending", completedAt: null, description: "Answer all five questions. Handwritten.",
    },
    { ...base, id: "a4", title: "Sheet 4 – Isometric projections", subject: subjects.eg, category: "homework", priority: "normal", dueAt: endOfDay(now, 4), status: "pending", completedAt: null },
    { ...base, id: "a5", title: "Read chapter 2 – Data types in pandas", subject: subjects.ds, category: "self_study", priority: "normal", dueAt: endOfDay(now, 6), status: "pending", completedAt: null },
    { ...base, id: "a6", title: "Tutorial 2 – Matrices and rank", subject: subjects.math, category: "tutorial", priority: "normal", dueAt: endOfDay(now, -3), status: "completed", completedAt: ago(now, 4 * DAY) },
    { ...base, id: "a7", title: "Assignment 1 – Interference", subject: subjects.phy, category: "assignment", priority: "important", dueAt: endOfDay(now, -6), status: "completed", completedAt: ago(now, 2 * HOUR) },
    { ...base, id: "a8", title: "Mini project proposal", subject: subjects.ds, category: "assignment", priority: "important", dueAt: endOfDay(now, 12), status: "pending", completedAt: null },
    { ...base, id: "a9", title: "Sheet 5 – Sections of solids", subject: subjects.eg, category: "homework", priority: "normal", dueAt: endOfDay(now, 12), status: "pending", completedAt: null },
  ];
}

export function previewNotifications(now: Date): NotificationItem[] {
  return [
    { id: "n1", type: "reminder", title: "Reminder: Assignment 2 – Wave optics problems", body: "Your Physics assignment is still pending. Please complete it as soon as possible.", priority: "urgent", senderName: "Anjali S (CR)", senderIsCr: true, senderGrantId: "g1", assignmentId: "a3", createdAt: ago(now, 1 * HOUR), readAt: null },
    { id: "n2", type: "announcement", title: "Lab batches for next week", body: "Batch A: Monday, Batch B: Wednesday. Bring your observation notebooks.", priority: "normal", senderName: "Anjali S (CR)", senderIsCr: true, senderGrantId: "g1", assignmentId: null, createdAt: ago(now, 3 * HOUR), readAt: null },
    { id: "n3", type: "due_tomorrow", title: "Lab record – Arrays and pointers is due tomorrow", body: null, priority: "important", senderName: null, senderIsCr: false, senderGrantId: null, assignmentId: "a2", createdAt: ago(now, 5 * HOUR), readAt: null },
    { id: "n4", type: "assignment_new", title: "New tutorial added: Partial differentiation", body: null, priority: "normal", senderName: "Anjali S (CR)", senderIsCr: true, senderGrantId: "g1", assignmentId: "a1", createdAt: ago(now, 26 * HOUR), readAt: ago(now, 20 * HOUR) },
    { id: "n5", type: "deadline_changed", title: "Deadline moved: Sheet 4 – Isometric projections", body: "New deadline is later this week.", priority: "normal", senderName: "Anjali S (CR)", senderIsCr: true, senderGrantId: "g1", assignmentId: "a4", createdAt: ago(now, 2 * DAY), readAt: ago(now, 2 * DAY) },
  ];
}

const drive = (id: string) => `https://drive.google.com/drive/folders/${id}`;

export function previewNotes(): { subjects: SubjectNotes[]; extra: SubjectNotes["modules"] } {
  return {
    subjects: [
      {
        subject: subjects.math,
        modules: [
          { id: "m1", name: "Module 1", notes: [
            { id: "x1", title: "Matrices – class notes", description: "Rank, echelon form, consistency", driveUrl: drive("preview-m1") },
            { id: "x2", title: "Solved tutorial 1 & 2", description: null, driveUrl: drive("preview-m1b") },
          ] },
          { id: "m2", name: "Module 2", notes: [{ id: "x3", title: "Partial differentiation", description: "Lecture slides", driveUrl: drive("preview-m2") }] },
          { id: "m3", name: "Additional resources", notes: [{ id: "x4", title: "Previous year question papers", description: null, driveUrl: drive("preview-pyq") }] },
        ],
      },
      {
        subject: subjects.phy,
        modules: [{ id: "m4", name: "Module 1", notes: [{ id: "x5", title: "Interference and diffraction", description: null, driveUrl: drive("preview-p1") }] }],
      },
      { subject: subjects.prog, modules: [{ id: "m5", name: "Module 1", notes: [{ id: "x6", title: "Lab manual", description: "All experiments", driveUrl: drive("preview-c1") }] }] },
      { subject: subjects.ds, modules: [] },
      { subject: subjects.eg, modules: [] },
    ],
    extra: [
      { id: "e1", name: "General", notes: [
        { id: "x7", title: "Academic calendar 2026–27", description: "University PDF", driveUrl: drive("preview-cal") },
        { id: "x8", title: "Syllabus – all subjects", description: null, driveUrl: drive("preview-syl") },
      ] },
    ],
  };
}

export const PREVIEW_CLASSES: ClassOption[] = [
  { batchId: "b-dsa", name: "S1DSA", department: "Data Science" },
  { batchId: "b-dsb", name: "S1DSB", department: "Data Science" },
  { batchId: "b-csa", name: "S1CSA", department: "Computer Science" },
];

export function previewBugReports(now: Date): BugReport[] {
  return [
    { id: "r1", title: "Calendar showed the wrong month after midnight", description: "Opened the calendar at 12:05 AM and it still showed the old month.", attachmentName: null, status: "resolved", adminNote: "Fixed. Thanks for reporting!", createdAt: ago(now, 9 * DAY) },
  ];
}

/** Example levels from the spec, with no images uploaded (shows the text fallback). */
export const PREVIEW_MEME_LEVELS: MemeLevel[] = [
  { id: "m0", minPending: 0, maxPending: 1, label: "Relaxed", imageUrl: null },
  { id: "m1", minPending: 2, maxPending: 2, label: "Slightly cooked", imageUrl: null },
  { id: "m2", minPending: 3, maxPending: 3, label: "Getting cooked", imageUrl: null },
  { id: "m3", minPending: 4, maxPending: 5, label: "Fully cooked", imageUrl: null },
  { id: "m4", minPending: 6, maxPending: 8, label: "Extra cooked", imageUrl: null },
  { id: "m5", minPending: 9, maxPending: null, label: "Beyond saving", imageUrl: null },
];
