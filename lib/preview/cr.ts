/**
 * DESIGN PREVIEW DATA for the CR workspace — Stage 2 only. Delete in Stage 3.
 * Names are generated placeholders, not real students.
 */
import type { CrAssignment, PromotionRecord, RosterStudent, SentNotification, TermInfo } from "../types";
import { PREVIEW_SUBJECTS, previewAssignments } from "./data";

const FIRST = ["Aadil", "Abin", "Adithya", "Afra", "Akhil", "Alan", "Alina", "Amal", "Amina", "Anagha", "Ananya", "Anjali", "Arjun", "Ashwin", "Athira", "Basil", "Devika", "Diya", "Fathima", "Gautham", "Hana", "Irfan", "Jithin", "Joel", "Kavya", "Lakshmi", "Meera", "Midhun", "Nandana", "Nihal", "Niya", "Rahul", "Riya", "Rohan", "Sana", "Sneha", "Sreya", "Vishnu"];
const LAST = ["K", "P", "M", "S", "R", "Nair", "Joseph", "Thomas", "Menon", "George", "Varghese", "Rahman", "Krishnan", "Pillai", "Ali", "Mathew"];

/** 60 placeholder students; roll numbers 1–62 with two gaps, like a real class list. */
export function previewRoster(): RosterStudent[] {
  const out: RosterStudent[] = [];
  for (let roll = 1; roll <= 62; roll++) {
    if (roll === 23 || roll === 51) continue;
    const name = roll === 41 ? "Fathima Noor" : `${FIRST[(roll * 7) % FIRST.length]} ${LAST[(roll * 5) % LAST.length]}`;
    out.push({ id: roll === 41 ? "preview-student" : `st-${roll}`, fullName: name, rollNo: roll, email: `b26co${String(roll + 100).padStart(3, "0")}@mace.ac.in` });
  }
  return out;
}

/** Deterministic pseudo-random 0..1 from a string, so the preview is stable between reloads. */
function rand(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

export function previewCrAssignments(now: Date): CrAssignment[] {
  const roster = previewRoster();
  const share: Record<string, number> = { a1: 0.35, a2: 0.2, a3: 0.7, a4: 0.1, a5: 0.05, a6: 0.95, a7: 0.88, a8: 0, a9: 0 };
  return previewAssignments(now).map((a) => {
    const selected = a.id === "a8";
    const recipients = selected ? roster.filter((s) => (s.rollNo >= 1 && s.rollNo <= 20) || (s.rollNo >= 38 && s.rollNo <= 45)) : roster;
    const completions: Record<string, string> = {};
    for (const s of recipients) {
      if (rand(a.id + s.id) < (share[a.id] ?? 0)) {
        const due = new Date(a.dueAt).getTime();
        const at = Math.min(now.getTime() - 3_600_000, due - rand(s.id + a.id) * 3 * 86_400_000);
        completions[s.id] = new Date(at).toISOString();
      }
    }
    return {
      id: a.id,
      title: a.title,
      description: a.description,
      subjectId: a.subject.id,
      category: a.category,
      priority: a.priority,
      assignedOn: a.assignedOn,
      dueAt: a.dueAt,
      attachmentUrl: a.attachmentUrl,
      facultyName: a.facultyName,
      audience: selected ? "selected" : "class",
      recipientIds: selected ? recipients.map((s) => s.id) : [],
      createdAt: new Date(a.assignedOn).toISOString(),
      updatedAt: new Date(a.assignedOn).toISOString(),
      completions,
    };
  });
}

export function previewSent(now: Date): SentNotification[] {
  return [
    { id: "sn1", title: "Reminder: Assignment 2 – Wave optics problems", body: "Your Physics assignment is still pending. Please complete it as soon as possible.", priority: "urgent", recipientCount: 18, audienceLabel: "18 students", createdAt: new Date(now.getTime() - 3_600_000).toISOString() },
    { id: "sn2", title: "Lab batches for next week", body: "Batch A: Monday, Batch B: Wednesday. Bring your observation notebooks.", priority: "normal", recipientCount: 60, audienceLabel: "Entire class", createdAt: new Date(now.getTime() - 3 * 3_600_000).toISOString() },
  ];
}

export const PREVIEW_TERM: TermInfo = {
  className: "S1DSB",
  batchLabel: "DS-B",
  semester: 1,
  maxSemesters: 8,
  namePattern: "S{sem}DSB",
  academicYear: "2026–27",
};

export const PREVIEW_PROMOTIONS: PromotionRecord[] = [];

export { PREVIEW_SUBJECTS };
