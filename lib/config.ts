/**
 * Small app-wide settings. In Stage 3 these are read from the `app_settings`
 * table (editable in Admin → Settings), with these env values as fallbacks.
 */
const IG_USER = /^[A-Za-z0-9._]{1,30}$/;

/** Contact Admin opens Instagram DMs: https://ig.me/m/<username>. Null until a username is set. */
export function adminInstagramUrl(username = process.env.NEXT_PUBLIC_ADMIN_INSTAGRAM): string | null {
  const u = username?.trim().replace(/^@/, "");
  return u && IG_USER.test(u) ? `https://ig.me/m/${u}` : null;
}
