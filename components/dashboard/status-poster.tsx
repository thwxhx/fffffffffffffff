"use client";

import Image from "next/image";
import { X } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/cn";
import { dueInWindow, levelFor, type MemeLevel, type MemeSettings } from "@/lib/meme";
import type { StudentAssignment } from "@/lib/types";

/**
 * Top-right poster. Default: a short encouragement + a small "How cooked are you?" link.
 * Opens on click, or by itself when the admin-set number of pending tasks fall due
 * inside the admin-set window. Everything is computed from the student's own list.
 */
export function StatusPoster({
  items,
  now,
  levels,
  settings,
}: {
  items: StudentAssignment[];
  now: Date;
  levels: MemeLevel[];
  settings: MemeSettings;
}) {
  const [manualOpen, setManualOpen] = useState(false);

  const pending = items.filter((a) => a.status === "pending").length;
  const soon = dueInWindow(items, now, settings.autoWindowHours);
  const auto = settings.enabled && settings.autoEnabled && soon >= settings.autoThreshold;
  const open = settings.enabled && (manualOpen || auto);
  const level = levelFor(levels, pending);

  return (
    <section
      aria-label="Your current status"
      className="relative overflow-hidden rounded-[var(--radius-card)] bg-accent-wash p-5"
    >
      {!open ? (
        <div className="flex min-h-[188px] flex-col">
          <div className="pr-24">
            <h2 className="text-[22px] leading-[1.15] font-semibold tracking-[-0.02em]">
              Small steps.
              <br />
              Big progress.
            </h2>
            <p className="mt-2 text-[14px] text-muted">
              {pending === 0 ? "Nothing pending. Enjoy it." : "One task at a time."}
            </p>
          </div>
          <div className="pointer-events-none absolute right-3 bottom-12 opacity-95">
            <Logo variant="icon" height={96} />
          </div>
          {settings.enabled && (
            <button
              type="button"
              onClick={() => setManualOpen(true)}
              className="mt-auto inline-flex h-9 w-fit items-center rounded-lg border border-accent/30 bg-surface px-3.5 text-[13px] font-medium text-accent-strong transition-colors hover:border-accent hover:bg-accent-soft"
            >
              How cooked are you?
            </button>
          )}
        </div>
      ) : (
        <div className="[animation:nc-reveal_240ms_ease-out]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[12px] font-medium tracking-[0.04em] text-muted uppercase">Your current status</p>
              <p className="mt-0.5 text-[17px] font-semibold">{level?.label ?? "Status"}</p>
            </div>
            {!auto && (
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close status"
                className="-mt-1 -mr-1 inline-flex size-8 items-center justify-center rounded-md text-muted hover:bg-surface hover:text-fg"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <MemeImage level={level} pending={pending} />

          <p className="mt-3 text-[13px] text-muted">
            {soon > 0 ? (
              <>
                <span className="tnum font-medium text-fg">{soon}</span> due in the next {settings.autoWindowHours} hours
              </>
            ) : (
              <>Nothing due in the next {settings.autoWindowHours} hours</>
            )}
            {auto && ". This stays open until you catch up."}
          </p>
        </div>
      )}
    </section>
  );
}

function MemeImage({ level, pending }: { level: MemeLevel | null; pending: number }) {
  const [failed, setFailed] = useState(false);
  const src = level?.imageUrl;
  if (src && !failed)
    return (
      <div className="mt-3 aspect-square w-full overflow-hidden rounded-[10px] border border-line bg-surface">
        <Image
          src={src}
          alt={level?.label ?? "Status meme"}
          width={600}
          height={600}
          unoptimized
          onError={() => setFailed(true)}
          className="size-full object-contain"
        />
      </div>
    );
  // No image uploaded by the admin (or it failed to load): a plain status instead of a broken image.
  return (
    <div className={cn("mt-3 flex items-center gap-4 rounded-[10px] border border-line bg-surface p-4")}>
      <Logo variant="icon" height={56} />
      <p>
        <span className="tnum block text-[30px] leading-none font-semibold tracking-[-0.02em]">{pending}</span>
        <span className="mt-1 block text-[13px] text-muted">assignment{pending === 1 ? "" : "s"} pending</span>
      </p>
    </div>
  );
}
