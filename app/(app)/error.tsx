"use client";

import { RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonClass } from "@/components/ui/button";

/** Shown inside the app shell if a page fails to render. The sidebar keeps working. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-md py-20 text-center">
      <h1 className="text-[20px] font-semibold">Something went wrong</h1>
      <p className="mt-2 text-[14px] text-muted">This page couldn&apos;t load. Your work is safe. Try again, or go back home.</p>
      {error.digest && <p className="mt-2 font-mono text-[12px] text-faint">Ref: {error.digest}</p>}
      <div className="mt-6 flex justify-center gap-2">
        <Button onClick={reset}>
          <RotateCcw className="size-4" aria-hidden /> Try again
        </Button>
        <Link href="/" className={buttonClass("secondary")}>Home</Link>
      </div>
    </div>
  );
}
