"use client";

import { createContext, use, useMemo, useState } from "react";
import { DEFAULT_MEME_SETTINGS, type MemeLevel, type MemeSettings } from "@/lib/meme";
import { PREVIEW_SETTINGS } from "@/lib/preview/admin";
import { PREVIEW_MEME_LEVELS } from "@/lib/preview/data";
import type { AppSettings, CrAvatar } from "@/lib/types";

/**
 * Platform-wide settings everyone's screens read: meme status levels, CR
 * notification avatars, the admin's contact link and sign-up rules.
 * The admin edits them (Admin → Settings); students only read.
 *
 * Stage 2: in-memory for this browser session. Stage 3: loaded from the
 * `app_settings`, `meme_levels`, `cr_avatars` and `branches` tables (read for
 * everyone, write for admins only, enforced by RLS) and refreshed by Realtime.
 */
interface PlatformData {
  settings: AppSettings;
  setSettings: (s: AppSettings) => void;
  avatars: CrAvatar[];
  setAvatar: (grantId: string, a: CrAvatar | null) => void;
  memeLevels: MemeLevel[];
  memeSettings: MemeSettings;
  setMeme: (levels: MemeLevel[], settings: MemeSettings) => void;
}

const Ctx = createContext<PlatformData | null>(null);

export function PlatformProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(PREVIEW_SETTINGS);
  const [avatars, setAvatars] = useState<CrAvatar[]>([]);
  const [memeLevels, setMemeLevels] = useState<MemeLevel[]>(PREVIEW_MEME_LEVELS);
  const [memeSettings, setMemeSettings] = useState<MemeSettings>(DEFAULT_MEME_SETTINGS);

  const value = useMemo<PlatformData>(
    () => ({
      settings,
      setSettings,
      avatars,
      setAvatar: (grantId, a) => setAvatars((xs) => [...xs.filter((x) => x.grantId !== grantId), ...(a ? [a] : [])]),
      memeLevels,
      memeSettings,
      setMeme: (levels, ms) => {
        setMemeLevels(levels);
        setMemeSettings(ms);
      },
    }),
    [settings, avatars, memeLevels, memeSettings],
  );
  return <Ctx value={value}>{children}</Ctx>;
}

export function usePlatform() {
  const c = use(Ctx);
  if (!c) throw new Error("usePlatform must be used inside PlatformProvider");
  return c;
}

/** Contact Admin link from the admin's saved Instagram username, or null if none is set. */
export function useAdminContactUrl() {
  const u = usePlatform().settings.adminInstagram.trim().replace(/^@/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(u) ? `https://ig.me/m/${u}` : null;
}
