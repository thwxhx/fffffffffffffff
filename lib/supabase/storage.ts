/**
 * File uploads to the three PRIVATE buckets (rules in supabase/migrations/…_storage_realtime.sql).
 * Files are shown through short-lived signed URLs, never public links.
 * Validation mirrors the bucket limits so users get a clear message before uploading.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUG_MAX_BYTES, BUG_TYPES } from "../validation/profile";

const SIGNED_URL_SECONDS = 60 * 60; // 1 hour

function ext(file: File) {
  return ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" } as Record<string, string>)[file.type] ?? "bin";
}

/** Bug screenshot → bug-attachments/{userId}/{uuid}.{ext}. Returns the path to pass to report_bug(). */
export async function uploadBugScreenshot(db: SupabaseClient, userId: string, file: File) {
  if (!BUG_TYPES.includes(file.type)) return { path: null, error: "Screenshots must be PNG, JPG or WebP." };
  if (file.size > BUG_MAX_BYTES) return { path: null, error: "Screenshots must be 5 MB or smaller." };
  const path = `${userId}/${crypto.randomUUID()}.${ext(file)}`;
  const { error } = await db.storage.from("bug-attachments").upload(path, file, { contentType: file.type, upsert: false });
  return { path: error ? null : path, error: error ? "Couldn't upload the screenshot." : null };
}

/** Admin: CR avatar → cr-avatars/{batchId}/{classRepId}.png (replaces any existing one), then records it. */
export async function uploadCrAvatar(db: SupabaseClient, batchId: string, classRepId: string, file: File) {
  if (file.type !== "image/png") return { error: "Use a PNG file." };
  if (file.size > 1024 * 1024) return { error: "Keep it under 1 MB." };
  const path = `${batchId}/${classRepId}.png`;
  const up = await db.storage.from("cr-avatars").upload(path, file, { contentType: "image/png", upsert: true });
  if (up.error) return { error: "Couldn't upload the avatar." };
  const { error } = await db.from("cr_avatars").upsert({ class_rep_id: classRepId, image_path: path, updated_at: new Date().toISOString() });
  return { error: error ? "Uploaded, but couldn't save it. Try again." : null };
}

export async function removeCrAvatar(db: SupabaseClient, batchId: string, classRepId: string) {
  await db.storage.from("cr-avatars").remove([`${batchId}/${classRepId}.png`]);
  const { error } = await db.from("cr_avatars").delete().eq("class_rep_id", classRepId);
  return { error: error ? "Couldn't remove the avatar." : null };
}

/** Admin: meme image → memes/{levelId}.{ext}, then stores the path on the level. */
export async function uploadMemeImage(db: SupabaseClient, levelId: string, file: File) {
  if (!["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) return { error: "Use PNG, JPG, WebP or GIF." };
  if (file.size > 2 * 1024 * 1024) return { error: "Keep images under 2 MB." };
  const path = `${levelId}.${ext(file)}`;
  const up = await db.storage.from("memes").upload(path, file, { contentType: file.type, upsert: true });
  if (up.error) return { error: "Couldn't upload the image." };
  const { error } = await db.from("meme_levels").update({ image_path: path }).eq("id", levelId);
  return { error: error ? "Uploaded, but couldn't save it. Try again." : null };
}

/** Signed URLs for many files at once: { path: url }. Missing/forbidden files are simply left out. */
export async function signedUrls(db: SupabaseClient, bucket: "memes" | "cr-avatars" | "bug-attachments", paths: string[]) {
  if (!paths.length) return {} as Record<string, string>;
  const { data } = await db.storage.from(bucket).createSignedUrls(paths, SIGNED_URL_SECONDS);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
