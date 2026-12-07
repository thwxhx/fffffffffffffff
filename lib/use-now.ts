"use client";

import { useEffect, useState } from "react";

/**
 * Current time that re-renders every `everyMs`. Starts from the server's time
 * so the first client render matches the HTML (no hydration mismatch).
 */
export function useNow(initialIso: string, everyMs = 30_000) {
  const [now, setNow] = useState(() => new Date(initialIso));
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), everyMs);
    const t = setTimeout(() => setNow(new Date()), 0);
    return () => {
      clearInterval(id);
      clearTimeout(t);
    };
  }, [everyMs]);
  return now;
}
