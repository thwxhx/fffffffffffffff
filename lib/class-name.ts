import type { Batch } from "./types";

/** A class's display name for a semester, from its configurable pattern: "S{sem}DSB" + 2 → "S2DSB". */
export const className = (b: Pick<Batch, "namePattern" | "semester">, sem = b.semester) => b.namePattern.replace("{sem}", String(sem));
