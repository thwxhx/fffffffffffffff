import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { buttonClass } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <Logo variant="icon" height={72} />
      <p className="mt-6 text-[13px] font-semibold tracking-[0.06em] text-accent-strong uppercase">404</p>
      <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.02em]">This page doesn&apos;t exist</h1>
      <p className="mt-2 max-w-sm text-[14.5px] text-muted">The link may be old, or the assignment may have been removed.</p>
      <Link href="/" className={buttonClass("primary", "md", "mt-6")}>Go to home</Link>
    </main>
  );
}
