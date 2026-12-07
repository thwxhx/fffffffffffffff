import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { ClientOnly } from "@/components/student/student-data";
import { buttonClass } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/page-header";
import { previewViewerForRole } from "@/lib/preview/role";

/**
 * Admin area. This check only shows a friendly message: in Stage 3 every admin
 * read and write is refused by the database unless is_admin() is true for the
 * caller, so typing an /admin URL gets a student nothing (Scenario 6).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await previewViewerForRole();
  if (viewer.role !== "admin")
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <ShieldAlert className="mx-auto size-9 text-faint" aria-hidden />
        <h1 className="mt-3 text-[18px] font-semibold">Admin access only</h1>
        <p className="mt-1.5 text-[14px] text-muted">You don&apos;t have permission to view this page.</p>
        <Link href="/" className={buttonClass("secondary", "md", "mt-5")}>Back to home</Link>
      </div>
    );
  return <ClientOnly fallback={<PageSkeleton />}>{children}</ClientOnly>;
}
