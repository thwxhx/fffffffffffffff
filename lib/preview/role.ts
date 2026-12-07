import "server-only";
import { cookies } from "next/headers";
import type { Viewer } from "../types";
import { previewViewer } from "./data";

/** DESIGN PREVIEW ONLY: lets you look at the CR/admin screens before login exists. */
export type PreviewRole = "student" | "cr" | "admin";
export const PREVIEW_ROLE_COOKIE = "nc-preview-role";

export async function previewRole(): Promise<PreviewRole> {
  const v = (await cookies()).get(PREVIEW_ROLE_COOKIE)?.value;
  return v === "cr" || v === "admin" ? v : "student";
}

export async function previewViewerForRole(): Promise<Viewer> {
  const role = await previewRole();
  const v = previewViewer();
  if (role === "cr") return { ...v, isCr: true };
  if (role === "admin") return { ...v, role: "admin", isCr: false };
  return v;
}
