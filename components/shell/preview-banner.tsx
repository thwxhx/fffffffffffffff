"use client";

import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

const ROLES = [
  { value: "student", label: "Student" },
  { value: "cr", label: "CR" },
  { value: "admin", label: "Admin" },
] as const;

/**
 * Shown on every screen while the UI runs on preview data (Stage 2).
 * The role switch only changes what this preview shows; real roles come
 * from the database in Stage 3 and this banner is deleted.
 */
export function PreviewBanner({ role }: { role: "student" | "cr" | "admin" }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-line bg-tint-amber px-4 py-1.5 text-[12.5px] text-warning">
      <span>Design preview · sample data, not connected to Supabase yet</span>
      <span className="inline-flex items-center gap-1" role="radiogroup" aria-label="Preview as">
        View as
        {ROLES.map((r) => (
          <button
            key={r.value}
            type="button"
            role="radio"
            aria-checked={role === r.value}
            onClick={() => {
              document.cookie = `nc-preview-role=${r.value}; path=/; max-age=31536000; samesite=lax`;
              router.refresh();
            }}
            className={cn(
              "rounded px-1.5 py-0.5 font-medium",
              role === r.value ? "bg-warning text-white dark:text-bg" : "hover:bg-warning/15",
            )}
          >
            {r.label}
          </button>
        ))}
      </span>
    </div>
  );
}
