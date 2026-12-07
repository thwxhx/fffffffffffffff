/** Returns the URL only if it's http(s); blocks javascript:, data: and anything malformed. */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

const DRIVE_HOSTS = new Set(["drive.google.com", "docs.google.com"]);

/** Notes only accept Google Drive / Docs links over https (same rule as the database check). */
export function isDriveUrl(raw: string) {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" && DRIVE_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
