import { CalendarCheck2, Lock, NotebookText } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ThemeSwitch } from "@/components/shell/theme-switch";

/** Sign-in pages: brand panel on wide screens, single column on phones. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <aside className="relative hidden flex-col justify-between bg-sidebar p-12 lg:flex">
        <Logo variant="row" height={44} priority />
        <div className="max-w-md">
          <p className="text-[30px] leading-[1.15] font-semibold tracking-[-0.02em]">
            Because you&apos;re definitely not cooking assignments.
          </p>
          <ul className="mt-8 space-y-4 text-[15px] text-fg/80">
            <li className="flex gap-3"><CalendarCheck2 className="size-5 shrink-0 text-accent-strong" aria-hidden /> Every deadline for your class, the moment your CR posts it.</li>
            <li className="flex gap-3"><NotebookText className="size-5 shrink-0 text-accent-strong" aria-hidden /> Notes and Drive links, sorted by subject.</li>
            <li className="flex gap-3"><Lock className="size-5 shrink-0 text-accent-strong" aria-hidden /> Your progress is private. Only you see what you&apos;ve finished.</li>
          </ul>
        </div>
        <p className="text-[12.5px] text-muted">For students of MACE, Kothamangalam</p>
      </aside>

      <main className="relative flex min-h-dvh flex-col px-4 py-6 sm:px-8 lg:min-h-0 lg:justify-center lg:py-12">
        <div className="absolute top-4 right-4">
          <ThemeSwitch compact />
        </div>
        <div className="mb-8 flex justify-center lg:hidden">
          <Logo variant="row" height={38} priority />
        </div>
        <div className="mx-auto w-full max-w-[440px]">{children}</div>
      </main>
    </div>
  );
}
