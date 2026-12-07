import { ForgotForm } from "@/components/auth/forgot-form";
import { connection } from "next/server";
import { getAuthConfig } from "@/lib/auth/config";

export const metadata = { title: "Reset password" };

export default async function ForgotPage() {
  await connection(); // settings (branches, domain, classes) can change any time: read per request
  const cfg = await getAuthConfig();
  return <ForgotForm emailDomain={cfg.emailDomain} />;
}
