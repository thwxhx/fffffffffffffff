"use client";

import { createContext, use, useCallback, useMemo, useState } from "react";
import { useStudentData, type NotesState } from "@/components/student/student-data";
import { PREVIEW_PROMOTIONS, PREVIEW_TERM, previewCrAssignments, previewRoster, previewSent } from "@/lib/preview/cr";
import type {
  CrAssignment,
  Priority,
  PromotionRecord,
  RosterStudent,
  SentNotification,
  StudentAssignment,
  Subject,
  TermInfo,
} from "@/lib/types";

/**
 * Everything the CR workspace reads and changes for their class.
 *
 * Stage 2: local preview state. Stage 3: each action becomes a call to a
 * database function (publish_assignment, send_notification, promote_batch …)
 * that re-checks the caller is an active CR of this class.
 */
export type { NotesState };

/** Stage 2 stand-in for this CR's grant id (used to attach the admin-uploaded avatar). */
const MY_GRANT_ID = "g-self";

interface CrData {
  term: TermInfo;
  roster: RosterStudent[];
  subjects: Subject[];
  /** Granted per CR by the admin. Without it the CR sees totals only. */
  canViewIndividual: boolean;
  assignments: CrAssignment[];
  sent: SentNotification[];
  notes: NotesState;
  promotions: PromotionRecord[];
  saveAssignment: (a: CrAssignment) => void;
  deleteAssignment: (id: string) => void;
  sendNotification: (n: Omit<SentNotification, "id" | "createdAt"> & { includesMe: boolean }) => void;
  setNotes: React.Dispatch<React.SetStateAction<NotesState>>;
  setSubjects: React.Dispatch<React.SetStateAction<Subject[]>>;
  promote: () => PromotionRecord;
}

const Ctx = createContext<CrData | null>(null);

export function CrDataProvider({ children }: { children: React.ReactNode }) {
  const student = useStudentData();
  const [roster] = useState(previewRoster);
  const [assignments, setAssignments] = useState(() => previewCrAssignments(new Date()));
  const [sent, setSent] = useState(() => previewSent(new Date()));
  const [term, setTerm] = useState(PREVIEW_TERM);
  const [promotions, setPromotions] = useState(PREVIEW_PROMOTIONS);
  // The class's subjects and notes are the same data the CR sees as a student.
  const { upsertAssignment, removeAssignment, pushNotification, archiveTerm, viewer, subjects, setSubjects, notes, setNotes } = student;

  const saveAssignment = useCallback(
    (a: CrAssignment) => {
      const old = assignments.find((x) => x.id === a.id);
      setAssignments((xs) => (xs.some((x) => x.id === a.id) ? xs.map((x) => (x.id === a.id ? a : x)) : [a, ...xs]));
      // Mirrors what Realtime does in Stage 3: the CR's own student view updates if they're a recipient.
      const forMe = a.audience === "class" || a.recipientIds.includes(viewer.id);
      const subject = subjects.find((s) => s.id === a.subjectId)!;
      if (forMe) {
        const sa: StudentAssignment = {
          id: a.id, title: a.title, description: a.description, subject, category: a.category, priority: a.priority,
          assignedOn: a.assignedOn, dueAt: a.dueAt, facultyName: a.facultyName, attachmentUrl: a.attachmentUrl,
          status: "pending", completedAt: null, version: 1,
        };
        upsertAssignment(sa);
        // Stage 3: publish_assignment / the due_at trigger insert one notification per recipient.
        const base = { body: null, priority: a.priority, senderName: `${viewer.fullName} (CR)`, senderIsCr: true, senderGrantId: MY_GRANT_ID, assignmentId: a.id };
        if (!old) pushNotification({ ...base, type: "assignment_new", title: `New ${subject.name} work: ${a.title}` });
        else if (old.dueAt !== a.dueAt) pushNotification({ ...base, type: "deadline_changed", title: `Deadline changed: ${a.title}` });
        else pushNotification({ ...base, type: "assignment_updated", title: `Updated: ${a.title}` });
      } else removeAssignment(a.id);
    },
    [assignments, subjects, upsertAssignment, removeAssignment, pushNotification, viewer.id, viewer.fullName],
  );

  const deleteAssignment = useCallback(
    (id: string) => {
      setAssignments((xs) => xs.filter((x) => x.id !== id));
      removeAssignment(id);
    },
    [removeAssignment],
  );

  const sendNotification = useCallback(
    ({ includesMe, ...n }: Omit<SentNotification, "id" | "createdAt"> & { includesMe: boolean }) => {
      setSent((xs) => [{ ...n, id: crypto.randomUUID(), createdAt: new Date().toISOString() }, ...xs]);
      // Each recipient gets their own copy; the CR gets one too if they picked themselves.
      if (includesMe)
        pushNotification({
          type: n.title.toLowerCase().startsWith("reminder") ? "reminder" : "announcement",
          title: n.title, body: n.body, priority: n.priority as Priority,
          senderName: `${viewer.fullName} (CR)`, senderIsCr: true, senderGrantId: MY_GRANT_ID, assignmentId: null,
        });
    },
    [pushNotification, viewer.fullName],
  );

  const promote = useCallback(() => {
    const next = term.semester + 1;
    const toName = term.namePattern.replace("{sem}", String(next));
    const rec: PromotionRecord = { id: crypto.randomUUID(), fromName: term.className, toName, studentCount: roster.length, by: viewer.fullName, at: new Date().toISOString() };
    setPromotions((p) => [rec, ...p]);
    setTerm((t) => ({ ...t, semester: next, className: toName }));
    // The old semester's work moves to Previous semesters and the new one starts empty
    // (Stage 3: promote_batch archives the term). The class name updates everywhere at once.
    archiveTerm(toName);
    setAssignments([]);
    return rec;
  }, [term, roster.length, viewer.fullName, archiveTerm]);

  const value = useMemo<CrData>(
    () => ({
      term, roster, subjects, canViewIndividual: true, assignments, sent, notes, promotions,
      saveAssignment, deleteAssignment, sendNotification, setNotes, setSubjects, promote,
    }),
    [term, roster, subjects, assignments, sent, notes, promotions, saveAssignment, deleteAssignment, sendNotification, setNotes, setSubjects, promote],
  );

  return <Ctx value={value}>{children}</Ctx>;
}

export function useCrData() {
  const c = use(Ctx);
  if (!c) throw new Error("useCrData must be used inside CrDataProvider");
  return c;
}
