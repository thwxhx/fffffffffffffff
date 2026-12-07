import { AssignmentProgressView } from "@/components/cr/assignment-progress";

export const metadata = { title: "Assignment progress" };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ published?: string; updated?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const notice = sp.published ? "published" : sp.updated ? "updated" : undefined;
  return <AssignmentProgressView key={id + (notice ?? "")} id={id} notice={notice} />;
}
