"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Search } from "lucide-react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import type { Viewer } from "@/lib/types";
import { BellAvatar, useBellLabel, useHasBellAvatar } from "./bell-avatar";
import { UserAvatar } from "./user-avatar";

function SearchBox({ onDone, autoFocus }: { onDone?: () => void; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        router.push(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
        setQ(""); // the results page has its own search box
        onDone?.();
      }}
      className="relative w-full"
    >
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-faint" aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search assignments, notes…"
        aria-label="Search assignments and notes"
        autoFocus={autoFocus}
        className="h-11 w-full rounded-xl border border-line bg-input pr-4 pl-10 text-[14px] text-fg placeholder:text-faint transition-colors outline-none hover:border-line-strong focus:border-accent focus:ring-3 focus:ring-accent/15"
      />
    </form>
  );
}

function Bellbutton({ unread }: { unread: number }) {
  const label = useBellLabel(unread);
  const hasAvatar = useHasBellAvatar();
  return (
    // Leaves room on the left for the floating CR avatar so it never covers the search button.
    <span className={`relative inline-flex transition-[margin] duration-300 ${hasAvatar ? "ml-9" : ""}`}>
      <BellAvatar />
    <Link
      href="/notifications"
      aria-label={label}
      className="relative inline-flex size-10 items-center justify-center rounded-full text-fg/80 hover:bg-surface-2 hover:text-fg"
    >
      <Bell className="size-[21px]" strokeWidth={1.8} aria-hidden />
      {unread > 0 && (
        <span className="absolute top-2 right-2.5 size-2.5 rounded-full border-2 border-bg bg-danger" aria-hidden />
      )}
    </Link>
    </span>
  );
}

export function Topbar({ viewer, unread, title }: { viewer: Viewer; unread: number; title: string }) {
  const [searching, setSearching] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-md lg:border-b-0 lg:bg-bg">
      {/* Desktop */}
      <div className="hidden h-[72px] items-center gap-6 px-8 lg:flex">
        <div className="w-full max-w-[540px]">
          <SearchBox />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Bellbutton unread={unread} />
          <Link href="/profile" aria-label="Your profile" className="rounded-full p-0.5 hover:ring-2 hover:ring-accent-soft">
            <UserAvatar name={viewer.fullName} size={38} />
          </Link>
        </div>
      </div>

      {/* Mobile */}
      <div className="flex h-14 items-center gap-2 px-4 lg:hidden">
        {searching ? (
          <>
            <SearchBox autoFocus onDone={() => setSearching(false)} />
            <button type="button" onClick={() => setSearching(false)} className="px-1 text-[14px] font-medium text-accent-strong">
              Cancel
            </button>
          </>
        ) : (
          <>
            <Link href="/" aria-label="NotCooked home">
              <Logo variant="icon" height={30} />
            </Link>
            <h1 className="ml-1 truncate text-[16px] font-semibold">{title}</h1>
            <div className="ml-auto flex items-center">
              <button
                type="button"
                onClick={() => setSearching(true)}
                aria-label="Search"
                className="inline-flex size-10 items-center justify-center rounded-full text-fg/80 hover:bg-surface-2"
              >
                <Search className="size-[20px]" strokeWidth={1.8} />
              </button>
              <Bellbutton unread={unread} />
            </div>
          </>
        )}
      </div>
    </header>
  );
}
