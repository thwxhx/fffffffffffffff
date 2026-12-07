import { SignupForm } from "@/components/auth/signup-form";
import { connection } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";

export const metadata = { title: "Create account" };

export default async function SignupPage() {
  await connection(); // settings (branches, domain, classes) can change any time: read per request
  const cfg = await getAuthConfig();
  return <SignupForm config={cfg} />;
}
