import { cn } from "@/lib/cn";

function Bone({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface-2", className)} />;
}

/** Same footprint as the dashboard, so nothing jumps when it loads. */
export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-[1360px]" aria-busy="true" aria-label="Loading your dashboard">
      <div className="grid grid-cols-1 gap-5 lg:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5 lg:space-y-6">
          <div className="space-y-2">
            <Bone className="h-8 w-64" />
            <Bone className="h-4 w-48" />
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Bone key={i} className="h-[118px] rounded-[var(--radius-card)]" />
            ))}
          </div>
          <div className="space-y-3 rounded-[var(--radius-card)] border border-line p-5">
            <Bone className="h-5 w-40" />
            <Bone className="h-8 w-80 max-w-full" />
            {[0, 1, 2, 3, 4].map((i) => (
              <Bone key={i} className="h-10" />
            ))}
          </div>
        </div>
        <div className="min-w-0 space-y-5 xl:pt-[76px]">
          <Bone className="h-[228px] rounded-[var(--radius-card)]" />
          <Bone className="h-[230px] rounded-[var(--radius-card)]" />
        </div>
      </div>
    </div>
  );
}
