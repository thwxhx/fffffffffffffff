import { LoginForm } from "@/components/auth/login-form";
import { getAuthConfig } from "@/lib/auth/config";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const [{ next }, cfg] = await Promise.all([searchParams, getAuthConfig()]);
  return <LoginForm emailDomain={cfg.emailDomain} next={next} preview={cfg.preview} />;
}
