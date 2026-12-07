import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { ClientOnly } from "@/components/student/student-data";
import { PageSkeleton } from "@/components/ui/page-header";
import { buttonClass } from "@/components/ui/button";
import { previewViewerForRole } from "@/lib/preview/role";

/**
 * CR area. This check is only for a friendly message: in Stage 3 every CR
 * read/write is also refused by the database unless the user has an active
 * class_reps grant for this class (revoking it takes effect on the next request).
 */
export default async function CrLayout({ children }: { children: React.ReactNode }) {
  const viewer = await previewViewerForRole();
  if (!viewer.isCr)
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <ShieldAlert className="mx-auto size-9 text-faint" aria-hidden />
        <h1 className="mt-3 text-[18px] font-semibold">Class rep access only</h1>
        <p className="mt-1.5 text-[14px] text-muted">This area is for your class representative. If you should have access, ask the admin.</p>
        <Link href="/" className={buttonClass("secondary", "md", "mt-5")}>
          Back to home
        </Link>
      </div>
    );
  // Dates use the CR's own timezone, so CR pages render in the browser (skeleton first).
  return <ClientOnly fallback={<PageSkeleton />}>{children}</ClientOnly>;
}
