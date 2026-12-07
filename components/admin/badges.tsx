import { Badge } from "@/components/ui/badge";
import type { AccountStatus } from "@/lib/types";

export function AccountBadge({ status }: { status: AccountStatus }) {
  if (status === "pending") return <Badge tone="amber">Awaiting approval</Badge>;
  if (status === "suspended") return <Badge tone="red">Suspended</Badge>;
  return <Badge tone="green">Active</Badge>;
}

export function RoleBadge({ role, isCr }: { role: "student" | "admin"; isCr: boolean }) {
  if (role === "admin") return <Badge tone="blue">Admin</Badge>;
  if (isCr) return <Badge tone="green">Class rep</Badge>;
  return <Badge tone="neutral">Student</Badge>;
}
