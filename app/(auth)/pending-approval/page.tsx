import { Clock3, MessageCircle, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { adminInstagramUrl } from "@/lib/config";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { currentClassName } from "@/lib/data/loaders";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Waiting for approval" };

type Status = "pending" | "suspended";

/**
 * Where accounts land when they can't use the app yet: waiting for the admin's
 * approval (if approval is switched on) or suspended. Active accounts are sent home.
 */
export default async function PendingApprovalPage({ searchParams }: { searchParams: Promise<{ preview?: string }> }) {
  let status: Status = "pending";
  let email = "";
  let className = "";

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) redirect("/login");
    const { data: profile } = await supabase.from("profiles").select("status, email, batch_id").eq("id", auth.user.id).maybeSingle();
    if (!profile || profile.status === "active") redirect("/");
    status = profile.status === "suspended" ? "suspended" : "pending";
    email = profile.email;
    className = profile.batch_id ? await currentClassName(supabase, profile.batch_id) : "";
  } else {
    // Design preview: ?preview=suspended shows the other state.
    status = (await searchParams).preview === "suspended" ? "suspended" : "pending";
    email = "b26co141@mace.ac.in";
    className = "S1DSB";
  }

  const ig = adminInstagramUrl();
  const pending = status === "pending";

  return (
    <div className="text-center">
      <span className={`mx-auto flex size-14 items-center justify-center rounded-full ${pending ? "bg-tint-amber text-warning" : "bg-tint-red text-danger"}`}>
        {pending ? <Clock3 className="size-7" aria-hidden /> : <ShieldAlert className="size-7" aria-hidden />}
      </span>
      <h1 className="mt-5 text-[24px] font-semibold tracking-[-0.02em]">{pending ? "Waiting for approval" : "Account suspended"}</h1>
      <p className="mx-auto mt-2 max-w-sm text-[14.5px] text-muted">
        {pending
          ? "Your email is verified. The admin checks every new account before it can see your class's work. This usually doesn't take long."
          : "You can't use NotCooked right now. If you think this is a mistake, contact the admin."}
      </p>

      <dl className="mx-auto mt-6 max-w-sm divide-y divide-line rounded-[var(--radius-card)] border border-line text-left text-[14px]">
        <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Email</dt><dd className="truncate">{email}</dd></div>
        {className && <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Class</dt><dd>{className}</dd></div>}
      </dl>

      <div className="mx-auto mt-6 flex max-w-sm flex-col gap-2">
        {pending && (
          <Link href="/pending-approval" prefetch={false} className={buttonClass("primary", "md", "h-11")}>Check again</Link>
        )}
        {ig && (
          <a href={ig} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "md", "h-11")}>
            <MessageCircle className="size-4" aria-hidden /> Contact admin
          </a>
        )}
        <form action={signOut}>
          <button type="submit" className={buttonClass("ghost", "md", "h-11 w-full text-muted")}>Sign out</button>
        </form>
      </div>
    </div>
  );
}
