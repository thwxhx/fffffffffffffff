"use client";

import { createContext, use, useCallback, useMemo, useState } from "react";
import { usePlatform } from "@/components/platform/platform-data";
import { useStudentData } from "@/components/student/student-data";
import type { MemeLevel, MemeSettings } from "@/lib/meme";
import { className } from "@/lib/class-name";
import {
  PREVIEW_ADMIN_PROMOTIONS,
  PREVIEW_BATCHES,
  previewAdminBugs,
  previewAdminStudents,
  previewAllAssignments,
  previewGrants,
  previewLogs,
  previewRequests,
} from "@/lib/preview/admin";
import { PREVIEW_SUBJECTS } from "@/lib/preview/data";
import type {
  AccountStatus,
  ActivityLog,
  AdminBugReport,
  AdminClassRequest,
  AdminPromotion,
  AdminStudent,
  AppSettings,
  Batch,
  BugStatus,
  CrAssignment,
  CrAvatar,
  CrGrant,
  Subject,
} from "@/lib/types";

export type AdminAssignment = CrAssignment & { batchId: string; createdBy: string; deletedAt: string | null };

/**
 * Admin workspace state. Stage 3: every action is a database function or a
 * server action (account deletion uses the Supabase Admin API on the server)
 * that checks `is_admin()` and writes the activity log in the same transaction.
 */
interface AdminData {
  batches: Batch[];
  students: AdminStudent[];
  grants: CrGrant[];
  assignments: AdminAssignment[];
  requests: AdminClassRequest[];
  bugs: AdminBugReport[];
  logs: ActivityLog[];
  promotions: AdminPromotion[];
  subjectsByBatch: Record<string, Subject[]>;
  settings: AppSettings;
  avatars: CrAvatar[];
  memeLevels: MemeLevel[];
  memeSettings: MemeSettings;

  batchName: (batchId: string) => string;
  studentById: (id: string) => AdminStudent | undefined;
  activeGrantFor: (userId: string) => CrGrant | undefined;

  updateStudent: (id: string, patch: { fullName: string; rollNo: number | null; admissionNo: string | null }) => string | null;
  moveStudent: (id: string, toBatchId: string, rollNo: number | null, reason: string) => string | null;
  setStatus: (id: string, status: AccountStatus) => void;
  rejectRegistration: (id: string) => void;
  deleteStudent: (id: string) => void;
  grantCr: (userId: string) => void;
  revokeCr: (grantId: string) => void;
  setIndividualAccess: (grantId: string, v: boolean) => void;
  notifyStudent: (id: string, title: string) => void;
  saveBatch: (b: Batch) => void;
  setSubjects: (batchId: string, subjects: Subject[]) => void;
  promote: (batchId: string) => void;
  revertPromotion: (promotionId: string) => string | null;
  setAssignmentDeleted: (id: string, deleted: boolean) => void;
  decideRequest: (id: string, approve: boolean, response: string, newRoll: number | null) => string | null;
  updateBug: (id: string, status: BugStatus, note: string) => void;
  saveSettings: (s: AppSettings) => void;
  setAvatar: (grantId: string, a: CrAvatar | null) => void;
  saveMeme: (levels: MemeLevel[], settings: MemeSettings) => void;
}

const Ctx = createContext<AdminData | null>(null);

export function AdminDataProvider({ children }: { children: React.ReactNode }) {
  const { viewer } = useStudentData();
  const me = viewer.fullName;
  const [now0] = useState(() => new Date());
  const [batches, setBatches] = useState(PREVIEW_BATCHES);
  const [students, setStudents] = useState(() => previewAdminStudents(now0));
  const [grants, setGrants] = useState(() => previewGrants(now0));
  const [assignments, setAssignments] = useState<AdminAssignment[]>(() => previewAllAssignments(now0));
  const [requests, setRequests] = useState(() => previewRequests(now0));
  const [bugs, setBugs] = useState(() => previewAdminBugs(now0));
  const [logs, setLogs] = useState(() => previewLogs(now0));
  const [promotions, setPromotions] = useState(() => PREVIEW_ADMIN_PROMOTIONS(now0));
  // Subjects belong to a semester (term), keyed "batchId#semester", so earlier semesters keep theirs.
  const [subjectsByTerm, setSubjectsByTerm] = useState<Record<string, Subject[]>>(() => ({
    "b-dsb#1": PREVIEW_SUBJECTS,
    "b-dsa#1": PREVIEW_SUBJECTS.map((s) => ({ ...s, id: `dsa-${s.id}` })),
    "b-csa#3": [{ id: "cs-dsa", name: "Data Structures", code: "CST201" }, { id: "cs-os", name: "Operating Systems", code: "CST206" }],
  }));
  const subjectsByBatch = useMemo(
    () => Object.fromEntries(batches.map((b) => [b.id, subjectsByTerm[`${b.id}#${b.semester}`] ?? []])),
    [batches, subjectsByTerm],
  );
  // Platform-wide settings are shared with every role's screens (see PlatformProvider).
  const platform = usePlatform();
  const { settings, avatars, memeLevels, memeSettings } = platform;

  const log = useCallback(
    (action: string, summary: string) =>
      setLogs((l) => [{ id: crypto.randomUUID(), actor: me, action, summary, at: new Date().toISOString() }, ...l]),
    [me],
  );

  const batchName = useCallback((id: string) => {
    const b = batches.find((x) => x.id === id);
    return b ? className(b) : "—";
  }, [batches]);
  const studentById = useCallback((id: string) => students.find((s) => s.id === id), [students]);
  const activeGrantFor = useCallback((userId: string) => grants.find((g) => g.userId === userId), [grants]);

  const rollTaken = useCallback(
    (batchId: string, rollNo: number | null, exceptId: string) =>
      rollNo !== null && students.some((s) => s.batchId === batchId && s.rollNo === rollNo && s.id !== exceptId && s.status !== "pending"),
    [students],
  );

  const value = useMemo<AdminData>(() => {
    const name = (id: string) => students.find((s) => s.id === id)?.fullName ?? "a student";
    return {
      batches, students, grants, assignments, requests, bugs, logs, promotions, subjectsByBatch, settings, avatars, memeLevels, memeSettings,
      batchName, studentById, activeGrantFor,

      updateStudent: (id, patch) => {
        const s = students.find((x) => x.id === id)!;
        if (rollTaken(s.batchId, patch.rollNo, id)) return `Roll number ${patch.rollNo} is already used in ${batchName(s.batchId)}.`;
        if (patch.admissionNo && students.some((x) => x.id !== id && x.admissionNo === patch.admissionNo))
          return `Admission number ${patch.admissionNo.toUpperCase()} belongs to another student.`;
        setStudents((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
        log("student.update", `Updated ${patch.fullName}'s details`);
        return null;
      },
      moveStudent: (id, toBatchId, rollNo, reason) => {
        const s = students.find((x) => x.id === id)!;
        if (rollTaken(toBatchId, rollNo, id)) return `Roll number ${rollNo} is already used in ${batchName(toBatchId)}. Give them a different one.`;
        setStudents((xs) => xs.map((x) => (x.id === id ? { ...x, batchId: toBatchId, rollNo } : x)));
        // A CR grant is tied to a class, so it ends when the student leaves that class.
        const g = grants.find((x) => x.userId === id);
        if (g) setGrants((xs) => xs.filter((x) => x.id !== g.id));
        log("class.move", `Moved ${s.fullName} from ${batchName(s.batchId)} to ${batchName(toBatchId)}${reason ? ` (${reason})` : ""}${g ? "; CR access ended" : ""}`);
        return null;
      },
      setStatus: (id, status) => {
        setStudents((xs) => xs.map((x) => (x.id === id ? { ...x, status } : x)));
        log(`account.${status === "active" ? "activate" : status}`, `${status === "active" ? "Activated" : "Suspended"} ${name(id)}'s account`);
      },
      rejectRegistration: (id) => {
        log("account.reject", `Rejected the registration of ${name(id)}`);
        setStudents((xs) => xs.filter((x) => x.id !== id));
      },
      deleteStudent: (id) => {
        const s = students.find((x) => x.id === id);
        setStudents((xs) => xs.filter((x) => x.id !== id));
        setGrants((xs) => xs.filter((x) => x.userId !== id));
        setRequests((xs) => xs.filter((x) => x.studentId !== id));
        setBugs((xs) => xs.map((b) => (b.studentId === id ? { ...b, studentId: null } : b)));
        log("account.delete", `Deleted the account of ${s?.fullName} (${s?.email}); audit records kept`);
      },
      grantCr: (userId) => {
        const s = students.find((x) => x.id === userId)!;
        setGrants((xs) => [...xs, { id: crypto.randomUUID(), userId, batchId: s.batchId, canViewIndividual: false, grantedAt: new Date().toISOString(), grantedBy: me }]);
        log("cr.grant", `Granted CR access to ${s.fullName} for ${batchName(s.batchId)}`);
      },
      revokeCr: (grantId) => {
        const g = grants.find((x) => x.id === grantId)!;
        setGrants((xs) => xs.filter((x) => x.id !== grantId));
        platform.setAvatar(grantId, null);
        log("cr.revoke", `Revoked CR access from ${name(g.userId)} (${batchName(g.batchId)})`);
      },
      setIndividualAccess: (grantId, v) => {
        const g = grants.find((x) => x.id === grantId)!;
        setGrants((xs) => xs.map((x) => (x.id === grantId ? { ...x, canViewIndividual: v } : x)));
        log("cr.permission", `${v ? "Allowed" : "Stopped"} ${name(g.userId)} ${v ? "to see" : "from seeing"} individual student progress`);
      },
      notifyStudent: (id, title) => log("notification.send", `Sent “${title}” to ${name(id)}`),
      saveBatch: (b) => {
        const exists = batches.some((x) => x.id === b.id);
        setBatches((xs) => (exists ? xs.map((x) => (x.id === b.id ? b : x)) : [...xs, b]));
        log(exists ? "class.update" : "class.create", `${exists ? "Updated" : "Created"} class ${b.label} (${className(b)})`);
      },
      setSubjects: (batchId, subs) => {
        const b = batches.find((x) => x.id === batchId)!;
        setSubjectsByTerm((m) => ({ ...m, [`${batchId}#${b.semester}`]: subs }));
        log("subject.update", `Updated subjects for ${batchName(batchId)}`);
      },
      promote: (batchId) => {
        const b = batches.find((x) => x.id === batchId)!;
        const count = students.filter((s) => s.batchId === batchId && s.status === "active").length;
        setPromotions((p) => [
          { id: crypto.randomUUID(), batchId, fromName: className(b), toName: className(b, b.semester + 1), fromSemester: b.semester, toSemester: b.semester + 1, studentCount: count, by: me, at: new Date().toISOString(), revertedAt: null },
          ...p,
        ]);
        // The new semester starts with no subjects; the old one keeps its own.
        setBatches((xs) => xs.map((x) => (x.id === batchId ? { ...x, semester: x.semester + 1 } : x)));
        log("class.promote", `Promoted ${className(b)} to ${className(b, b.semester + 1)} (${count} students)`);
      },
      revertPromotion: (pid) => {
        const p = promotions.find((x) => x.id === pid)!;
        const b = batches.find((x) => x.id === p.batchId)!;
        if (b.semester !== p.toSemester) return "Only the latest promotion of a class can be reversed.";
        // Safe only while the new semester is still empty.
        const newWork = assignments.filter((a) => a.batchId === b.id && a.createdAt > p.at && !a.deletedAt).length;
        const newSubjects = (subjectsByBatch[b.id] ?? []).length;
        if (newWork || newSubjects)
          return `${p.toName} already has ${newWork ? `${newWork} assignment${newWork === 1 ? "" : "s"}` : ""}${newWork && newSubjects ? " and " : ""}${newSubjects ? `${newSubjects} subject${newSubjects === 1 ? "" : "s"}` : ""}. Remove them first, so nothing is lost.`;
        setBatches((xs) => xs.map((x) => (x.id === b.id ? { ...x, semester: p.fromSemester } : x)));
        setPromotions((xs) => xs.map((x) => (x.id === pid ? { ...x, revertedAt: new Date().toISOString() } : x)));
        log("class.promote_revert", `Reversed promotion ${p.fromName} → ${p.toName}`);
        return null;
      },
      setAssignmentDeleted: (id, del) => {
        const a = assignments.find((x) => x.id === id)!;
        setAssignments((xs) => xs.map((x) => (x.id === id ? { ...x, deletedAt: del ? new Date().toISOString() : null } : x)));
        log(del ? "assignment.delete" : "assignment.restore", `${del ? "Deleted" : "Restored"} “${a.title}” (${batchName(a.batchId)})`);
      },
      decideRequest: (id, approve, response, newRoll) => {
        const r = requests.find((x) => x.id === id)!;
        const s = students.find((x) => x.id === r.studentId);
        if (approve && s) {
          const roll = newRoll ?? s.rollNo;
          if (rollTaken(r.toBatchId, roll, s.id)) return `Roll number ${roll} is taken in ${batchName(r.toBatchId)}. Enter a new roll number for this student.`;
          setStudents((xs) => xs.map((x) => (x.id === s.id ? { ...x, batchId: r.toBatchId, rollNo: roll } : x)));
          const g = grants.find((x) => x.userId === s.id);
          if (g) setGrants((xs) => xs.filter((x) => x.id !== g.id));
        }
        setRequests((xs) => xs.map((x) => (x.id === id ? { ...x, status: approve ? "approved" : "rejected", adminResponse: response || null, reviewedAt: new Date().toISOString() } : x)));
        log(approve ? "class.approve" : "class.reject", `${approve ? "Approved" : "Rejected"} ${s?.fullName}'s request to move from ${batchName(r.fromBatchId)} to ${batchName(r.toBatchId)}`);
        return null;
      },
      updateBug: (id, status, note) => {
        const b = bugs.find((x) => x.id === id)!;
        setBugs((xs) => xs.map((x) => (x.id === id ? { ...x, status, adminNote: note || null } : x)));
        log("bug.update", `Marked bug “${b.title}” as ${status}`);
      },
      saveSettings: (s) => {
        platform.setSettings(s);
        log("settings.update", "Updated platform settings");
      },
      setAvatar: (grantId, a) => {
        const g = grants.find((x) => x.id === grantId);
        platform.setAvatar(grantId, a);
        log(a ? "avatar.set" : "avatar.remove", `${a ? "Set" : "Removed"} the notification avatar for ${g ? name(g.userId) : "a CR"}`);
      },
      saveMeme: (levels, ms) => {
        platform.setMeme(levels, ms);
        log("meme.update", "Updated meme status levels and settings");
      },
    };
  }, [batches, students, grants, assignments, requests, bugs, logs, promotions, subjectsByBatch, settings, avatars, memeLevels, memeSettings, batchName, studentById, activeGrantFor, rollTaken, log, me, platform]);

  return <Ctx value={value}>{children}</Ctx>;
}

export function useAdminData() {
  const c = use(Ctx);
  if (!c) throw new Error("useAdminData must be used inside AdminDataProvider");
  return c;
}
