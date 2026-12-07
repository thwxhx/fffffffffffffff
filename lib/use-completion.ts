"use client";

import { useCallback, useState } from "react";
import type { StudentAssignment } from "./types";

export const UNDO_WINDOW_MS = 60_000;

/**
 * What unticking should do, based on when it was completed (the database's
 * `completed_at`, never a browser timer): undo straight away within 60 s,
 * otherwise ask for confirmation first.
 */
export function untickDecision(completedAt: string | null, nowMs: number): "undo" | "confirm" {
  if (!completedAt) return "confirm";
  const age = nowMs - new Date(completedAt).getTime();
  return age >= 0 && age <= UNDO_WINDOW_MS ? "undo" : "confirm";
}

/**
 * Tick / untick with the 60-second rule (docs §7).
 *
 * Stage 2 applies the change locally. In Stage 3 `commit` becomes a call to the
 * `set_completion` database function, which uses the database clock and the
 * row version, so the rule holds after a refresh or on another device.
 */
export function useCompletion(
  setItems: React.Dispatch<React.SetStateAction<StudentAssignment[]>>,
) {
  const [confirming, setConfirming] = useState<StudentAssignment | null>(null);

  const commit = useCallback(
    (id: string, done: boolean) => {
      setItems((items) =>
        items.map((a) =>
          a.id === id
            ? {
                ...a,
                status: done ? "completed" : "pending",
                completedAt: done ? new Date().toISOString() : null,
                version: a.version + 1,
              }
            : a,
        ),
      );
    },
    [setItems],
  );

  const toggle = useCallback(
    (a: StudentAssignment) => {
      if (a.status === "pending") return commit(a.id, true);
      if (untickDecision(a.completedAt, Date.now()) === "undo") return commit(a.id, false);
      setConfirming(a);
    },
    [commit],
  );

  return {
    toggle,
    confirming,
    confirm: () => {
      if (confirming) commit(confirming.id, false);
      setConfirming(null);
    },
    cancel: () => setConfirming(null),
  };
}
