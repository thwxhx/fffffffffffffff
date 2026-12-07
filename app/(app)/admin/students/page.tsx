import { StudentsView } from "@/components/admin/students-view";

export const metadata = { title: "Students" };

export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string; status?: string }> }) {
  const sp = await searchParams;
  return <StudentsView key={`${sp.class}-${sp.status}`} initialClass={sp.class} initialStatus={sp.status} />;
}
