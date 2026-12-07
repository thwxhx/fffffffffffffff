/**
 * Core rules of NotCooked. These same functions run in the browser and (in
 * Stage 3) in the server actions, so testing them here covers both.
 * Run: npm test
 */
import { describe, expect, it } from "vitest";
import { checkCollegeEmail, DEFAULT_ADMISSION_CONFIG as ADM, parseAdmissionNo, suggestAdmissionNo } from "@/lib/admission";
import { dayStates, monthGrid } from "@/lib/calendar";
import { computeStats, dayDiff, deadlineState, formatDue, localDayKey } from "@/lib/deadlines";
import { dueInWindow, levelFor, type MemeLevel } from "@/lib/meme";
import { progressOf } from "@/lib/progress";
import { addStudent, EMPTY_SELECTION, mergeRanges, parseRange, removeStudent, resolveSelection } from "@/lib/recipients";
import type { CrAssignment, RosterStudent, StudentAssignment } from "@/lib/types";
import { isDriveUrl, safeHttpUrl } from "@/lib/url";
import { untickDecision, UNDO_WINDOW_MS } from "@/lib/use-completion";
import { assignmentSchema } from "@/lib/validation/assignment";
import { signupSchema } from "@/lib/validation/auth";
import { noteSchema, subjectSchema } from "@/lib/validation/notes";
import { profileSchema } from "@/lib/validation/profile";

const NOW = new Date(2026, 11, 2, 14, 0); // 2 Dec 2026, 2:00 PM local
const at = (d: number, h = 23, m = 59) => new Date(2026, 11, 2 + d, h, m).toISOString();

function item(p: Partial<StudentAssignment>): StudentAssignment {
  return {
    id: Math.random().toString(36).slice(2), title: "T", description: null, subject: { id: "s", name: "Maths", code: "MAT101" },
    category: "tutorial", priority: "normal", assignedOn: "2026-11-28", dueAt: at(1), facultyName: null, attachmentUrl: null,
    status: "pending", completedAt: null, version: 1, ...p,
  };
}

describe("college email: only the domain matters", () => {
  it.each(["b26co152@mace.ac.in", "student@mace.ac.in", "abc123@mace.ac.in", "  Student@MACE.ac.in "])("allows %s", (e) => {
    expect(checkCollegeEmail(e)).toBeNull();
  });
  it.each(["student@gmail.com", "student@mace.com", "b26co152@gmail.com", "b26co152@othercollege.com", "x@sub.mace.ac.in", "bad@@mace.ac.in", ""])("rejects %s", (e) => {
    expect(checkCollegeEmail(e)).not.toBeNull();
  });
});

describe("admission number", () => {
  it("decodes b26co152", () => {
    const r = parseAdmissionNo("B26CO152", ADM);
    expect(r.ok && r.data).toMatchObject({ value: "b26co152", prefix: "b", year: 2026, serial: "152" });
    expect(r.ok && r.data.branch.code).toBe("co");
  });
  it("rejects unknown branch, prefix, length and shape", () => {
    expect(parseAdmissionNo("b26xx152", ADM).ok).toBe(false);
    expect(parseAdmissionNo("l26co152", ADM).ok).toBe(false);
    expect(parseAdmissionNo("b26co12345", ADM).ok).toBe(false);
    expect(parseAdmissionNo("b2co152", ADM).ok).toBe(false);
  });
  it("accepts a branch added by the admin, and refuses one switched off", () => {
    const withMe = { ...ADM, branches: [...ADM.branches, { code: "me", name: "Mechanical", active: true }] };
    expect(parseAdmissionNo("b26me101", withMe).ok).toBe(true);
    const coOff = { ...ADM, branches: ADM.branches.map((b) => (b.code === "co" ? { ...b, active: false } : b)) };
    expect(parseAdmissionNo("b26co152", coOff).ok).toBe(false);
  });
  it("suggests it from the email only when the username is one", () => {
    expect(suggestAdmissionNo("b26co152@mace.ac.in", ADM)).toBe("b26co152");
    expect(suggestAdmissionNo("student@mace.ac.in", ADM)).toBeNull();
  });
});

describe("sign-up form", () => {
  const schema = signupSchema("mace.ac.in", ADM);
  const ok = { fullName: "Muhammed Thwaha", email: "anyone@mace.ac.in", admissionNo: "", batchId: "b1", rollNo: "41", password: "cooked2026", confirmPassword: "cooked2026" };
  it("accepts a valid form with no admission number", () => expect(schema.safeParse(ok).success).toBe(true));
  it("rejects personal email", () => expect(schema.safeParse({ ...ok, email: "a@gmail.com" }).success).toBe(false));
  it("rejects weak or mismatched passwords", () => {
    expect(schema.safeParse({ ...ok, password: "password", confirmPassword: "password" }).success).toBe(false);
    expect(schema.safeParse({ ...ok, confirmPassword: "cooked2027" }).success).toBe(false);
  });
  it("checks the admission number only when given", () => {
    expect(schema.safeParse({ ...ok, admissionNo: "b26co152" }).success).toBe(true);
    expect(schema.safeParse({ ...ok, admissionNo: "b26zz152" }).success).toBe(false);
  });
});

describe("60-second undo", () => {
  const now = NOW.getTime();
  it("undoes immediately within 60 s of completing", () => {
    expect(untickDecision(new Date(now - 5_000).toISOString(), now)).toBe("undo");
    expect(untickDecision(new Date(now - UNDO_WINDOW_MS).toISOString(), now)).toBe("undo");
  });
  it("asks for confirmation after 60 s", () => {
    expect(untickDecision(new Date(now - UNDO_WINDOW_MS - 1).toISOString(), now)).toBe("confirm");
    expect(untickDecision(new Date(now - 86_400_000).toISOString(), now)).toBe("confirm");
  });
  it("asks for confirmation if the time is missing or in the future (clock skew)", () => {
    expect(untickDecision(null, now)).toBe("confirm");
    expect(untickDecision(new Date(now + 10_000).toISOString(), now)).toBe("confirm");
  });
});

describe("deadlines", () => {
  it("classifies by the student's local calendar day", () => {
    expect(deadlineState({ status: "pending", dueAt: at(0) }, NOW)).toBe("today");
    expect(deadlineState({ status: "pending", dueAt: at(1) }, NOW)).toBe("tomorrow");
    expect(deadlineState({ status: "pending", dueAt: at(5) }, NOW)).toBe("week");
    expect(deadlineState({ status: "pending", dueAt: at(9) }, NOW)).toBe("later");
    expect(deadlineState({ status: "pending", dueAt: at(0, 13, 0) }, NOW)).toBe("overdue");
    expect(deadlineState({ status: "completed", dueAt: at(-3) }, NOW)).toBe("completed");
  });
  it("counts calendar days, not 24-hour blocks", () => {
    expect(dayDiff(new Date(at(3, 23, 59)), NOW)).toBe(3);
    expect(formatDue(at(1, 17, 0), NOW)).toMatch(/^Tomorrow/);
  });
  it("computes dashboard numbers", () => {
    const s = computeStats(
      [
        item({ dueAt: at(-1) }), // overdue
        item({ dueAt: at(1) }), // due in 48 h + this week
        item({ dueAt: at(5) }), // this week
        item({ status: "completed", completedAt: new Date(NOW.getTime() - 3_600_000).toISOString() }),
      ],
      NOW,
    );
    expect(s).toMatchObject({ completed: 1, completedThisWeek: 1, pending: 3, overdue: 1, dueIn48h: 1, dueThisWeek: 2, total: 4 });
  });
});

describe("calendar colours", () => {
  it("is red if anything due that day is pending, green only when all are done", () => {
    const m = dayStates([
      item({ dueAt: at(0), status: "completed", completedAt: at(-1) }),
      item({ dueAt: at(0) }),
      item({ dueAt: at(1), status: "completed", completedAt: at(-1) }),
    ]);
    expect(m.get(localDayKey(new Date(at(0))))).toBe("pending");
    expect(m.get(localDayKey(new Date(at(1))))).toBe("done");
    expect(m.get(localDayKey(new Date(at(2))))).toBeUndefined();
  });
  it("builds whole weeks starting on Sunday", () => {
    const weeks = monthGrid(2026, 11);
    expect(weeks.every((w) => w.length === 7 && w[0].getDay() === 0)).toBe(true);
    expect(weeks.flat().some((d) => d.getMonth() === 11 && d.getDate() === 31)).toBe(true);
  });
});

describe("meme status", () => {
  const levels: MemeLevel[] = [
    { id: "a", minPending: 0, maxPending: 1, label: "Relaxed", imageUrl: null },
    { id: "b", minPending: 2, maxPending: 3, label: "Cooking", imageUrl: null },
    { id: "c", minPending: 4, maxPending: null, label: "Cooked", imageUrl: null },
  ];
  it("picks the level for the pending count", () => {
    expect(levelFor(levels, 0)?.label).toBe("Relaxed");
    expect(levelFor(levels, 3)?.label).toBe("Cooking");
    expect(levelFor(levels, 50)?.label).toBe("Cooked");
  });
  it("auto-trigger counts only pending work due between now and the window (not overdue, not done)", () => {
    const list = [item({ dueAt: at(1) }), item({ dueAt: at(0) }), item({ dueAt: at(-1) }), item({ dueAt: at(5) }), item({ dueAt: at(1), status: "completed" })];
    expect(dueInWindow(list, NOW, 48)).toBe(2);
  });
});

describe("recipients (targeted assignments and notifications)", () => {
  const roster: RosterStudent[] = Array.from({ length: 60 }, (_, i) => ({ id: `s${i + 1}`, fullName: `S${i + 1}`, rollNo: i + 1, email: "" })).filter((s) => s.rollNo !== 23);
  it("merges overlapping ranges and never double-counts", () => {
    const sel = { ...EMPTY_SELECTION, ranges: mergeRanges([{ from: 1, to: 10 }, { from: 5, to: 15 }, { from: 20, to: 30 }, { from: 45, to: 50 }]) };
    expect(sel.ranges).toEqual([{ from: 1, to: 15 }, { from: 20, to: 30 }, { from: 45, to: 50 }]);
    expect(resolveSelection(addStudent(sel, "s12"), roster)).toHaveLength(15 + 10 + 6); // roll 23 doesn't exist
  });
  it("lets you remove one student from a range and add them back", () => {
    const sel = { ...EMPTY_SELECTION, ranges: [{ from: 1, to: 10 }] };
    const removed = removeStudent(sel, "s5", roster);
    expect(resolveSelection(removed, roster).map((s) => s.id)).not.toContain("s5");
    expect(resolveSelection(addStudent(removed, "s5"), roster)).toHaveLength(10);
  });
  it("ignores anyone not in the class", () => {
    expect(resolveSelection(addStudent(EMPTY_SELECTION, "outsider"), roster)).toHaveLength(0);
  });
  it("validates range inputs", () => {
    expect(typeof parseRange("30", "20")).toBe("string");
    expect(typeof parseRange("a", "3")).toBe("string");
    expect(parseRange("7", "")).toEqual({ from: 7, to: 7 });
  });
});

describe("class progress", () => {
  const roster: RosterStudent[] = [1, 2, 3, 4].map((n) => ({ id: `s${n}`, fullName: `S${n}`, rollNo: n, email: "" }));
  const base: CrAssignment = {
    id: "a", title: "T", description: null, subjectId: "s", category: "assignment", priority: "normal", assignedOn: "2026-11-28",
    dueAt: at(-1), attachmentUrl: null, facultyName: null, audience: "class", recipientIds: [], createdAt: at(-5), updatedAt: at(-5), completions: {},
  };
  it("counts completed, missed and late against the right recipients", () => {
    const p = progressOf({ ...base, completions: { s1: at(-2), s2: at(0) } }, roster, NOW);
    expect(p).toMatchObject({ completed: 2, pending: 2, missed: 2, late: 1, pct: 50 });
  });
  it("targeted assignments only count their recipients", () => {
    const p = progressOf({ ...base, audience: "selected", recipientIds: ["s1", "s3"], dueAt: at(3), completions: { s1: at(-1), s2: at(-1) } }, roster, NOW);
    expect(p).toMatchObject({ completed: 1, pending: 1, missed: 0 });
    expect(p.eligible.map((s) => s.id)).toEqual(["s1", "s3"]);
  });
});

describe("links are safe", () => {
  it("only opens http(s) links", () => {
    expect(safeHttpUrl("https://drive.google.com/x")).toBeTruthy();
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("data:text/html,<script>")).toBeNull();
  });
  it("notes accept only Google Drive / Docs over https", () => {
    expect(isDriveUrl("https://drive.google.com/file/d/1/view")).toBe(true);
    expect(isDriveUrl("https://docs.google.com/document/d/1")).toBe(true);
    expect(isDriveUrl("http://drive.google.com/x")).toBe(false);
    expect(isDriveUrl("https://drive.google.com.evil.com/x")).toBe(false);
    expect(noteSchema.safeParse({ title: "M1", description: "", driveUrl: "https://example.com/a.pdf" }).success).toBe(false);
  });
});

describe("forms", () => {
  it("profile: roll number must be a whole number 1–999", () => {
    expect(profileSchema.safeParse({ fullName: "Ann Mary", rollNo: "12" }).success).toBe(true);
    expect(profileSchema.safeParse({ fullName: "Ann Mary", rollNo: "0" }).success).toBe(false);
    expect(profileSchema.safeParse({ fullName: "<script>", rollNo: "12" }).success).toBe(false);
  });
  it("subject codes are 2–12 letters/digits", () => {
    expect(subjectSchema.safeParse({ name: "Maths", code: "mat101" }).data?.code).toBe("MAT101");
    expect(subjectSchema.safeParse({ name: "Maths", code: "M" }).success).toBe(false);
  });
  it("assignment: deadline not before assigned date; selected needs recipients; link must be http(s)", () => {
    const ok = { title: "Tutorial 4", description: "", subjectId: "s", category: "tutorial", priority: "normal", assignedOn: "2026-12-02", dueDate: "2026-12-05", dueTime: "23:59", attachmentUrl: "", facultyName: "", audience: "class", recipientCount: 60 } as const;
    expect(assignmentSchema.safeParse(ok).success).toBe(true);
    expect(assignmentSchema.safeParse({ ...ok, dueDate: "2026-12-01" }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...ok, audience: "selected", recipientCount: 0 }).success).toBe(false);
    expect(assignmentSchema.safeParse({ ...ok, attachmentUrl: "javascript:alert(1)" }).success).toBe(false);
  });
});
