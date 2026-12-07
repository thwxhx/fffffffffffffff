"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { usePlatform } from "@/components/platform/platform-data";
import { useStudentData } from "@/components/student/student-data";
import { cn } from "@/lib/cn";

interface Shown {
  key: string;
  src: string;
  name: string;
  more: number;
}

/** True while a CR avatar should show (the top bar makes room for it). */
export function useHasBellAvatar() {
  const { notifications } = useStudentData();
  const { avatars } = usePlatform();
  return notifications.some((n) => !n.readAt && n.senderIsCr && n.senderGrantId && avatars.some((a) => a.grantId === n.senderGrantId));
}

/**
 * The admin-uploaded avatar of the CR whose notification is waiting unread.
 * - Only CR notifications whose sender has an avatar count; otherwise the bell behaves normally.
 * - Several unread from different CRs: the latest sender's avatar plus a "+N" count.
 * - Opening a notification marks only that one read; when none are left, the avatar fades out.
 * - Sits beside the bell with pointer-events off, so the bell stays fully clickable.
 * - Gentle float; none at all when the user prefers reduced motion (global CSS rule).
 */
export function BellAvatar() {
  const { notifications } = useStudentData();
  const { avatars } = usePlatform();

  const unread = notifications
    .filter((n) => !n.readAt && n.senderIsCr && n.senderGrantId && avatars.some((a) => a.grantId === n.senderGrantId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = unread[0];
  const avatar = latest && avatars.find((a) => a.grantId === latest.senderGrantId);
  const target: Shown | null = latest && avatar ? { key: avatar.grantId, src: avatar.dataUrl, name: latest.senderName ?? "Your CR", more: unread.length - 1 } : null;

  // Keep the last avatar on screen briefly so it can fade out instead of vanishing.
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [prev, setPrev] = useState<Shown | null>(target);
  if (prev?.key !== target?.key || prev?.more !== target?.more) {
    if (prev && !target) setLeaving(prev);
    setPrev(target);
  }
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(null), 450);
    return () => clearTimeout(t);
  }, [leaving]);

  const shown = target ?? leaving;
  if (!shown || failed === shown.src) return null;

  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute top-1/2 right-full mr-0.5 flex -translate-y-1/2 items-center transition-opacity duration-400",
        target ? "opacity-100" : "opacity-0",
      )}
    >
      <span className="relative block size-8 [animation:nc-float_3.2s_ease-in-out_infinite]">
        <Image
          src={shown.src}
          alt=""
          width={32}
          height={32}
          unoptimized
          onError={() => setFailed(shown.src)}
          className="size-8 object-contain drop-shadow-[0_2px_3px_rgb(0_0_0/0.15)]"
        />
        {shown.more > 0 && (
          <span className="tnum absolute -bottom-1 -left-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-accent-fg ring-2 ring-bg">
            +{shown.more}
          </span>
        )}
      </span>
    </span>
  );
}

/** Text for the bell's accessible name, e.g. "Notifications, 3 unread, latest from Anjali S (CR)". */
export function useBellLabel(unread: number) {
  const { notifications } = useStudentData();
  const latestCr = notifications.filter((n) => !n.readAt && n.senderIsCr).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!unread) return "Notifications";
  return `Notifications, ${unread} unread${latestCr?.senderName ? `, latest from ${latestCr.senderName}` : ""}`;
}
