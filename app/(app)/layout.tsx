import { connection } from "next/server";
import { AdminDataProvider } from "@/components/admin/admin-data";
import { CrDataProvider } from "@/components/cr/cr-data";
import { PlatformProvider } from "@/components/platform/platform-data";
import { PreviewBanner } from "@/components/shell/preview-banner";
import { StudentDataProvider } from "@/components/student/student-data";
import { StudentShell } from "@/components/student/student-shell";
import { previewRole, previewViewerForRole } from "@/lib/preview/role";

// Stage 2: the signed-in viewer comes from preview data (+ the preview role switch).
// Stage 3 replaces this with the Supabase session + profile lookup.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await connection(); // per-request: "now" and the session differ every time
  const [viewer, role] = await Promise.all([previewViewerForRole(), previewRole()]);
  return (
    // key: switching preview role resets client state like a fresh sign-in would
    <PlatformProvider key={role}>
    <StudentDataProvider viewer={viewer} nowIso={new Date().toISOString()}>
      {/* CR/admin state sits above every page so it survives moving between workspaces. */}
      {viewer.isCr ? (
        <CrDataProvider>
          <StudentShell banner={<PreviewBanner role={role} />}>{children}</StudentShell>
        </CrDataProvider>
      ) : viewer.role === "admin" ? (
        <AdminDataProvider>
          <StudentShell banner={<PreviewBanner role={role} />}>{children}</StudentShell>
        </AdminDataProvider>
      ) : (
        <StudentShell banner={<PreviewBanner role={role} />}>{children}</StudentShell>
      )}
    </StudentDataProvider>
    </PlatformProvider>
  );
}
