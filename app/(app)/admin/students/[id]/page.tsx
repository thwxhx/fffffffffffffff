import { StudentDetail } from "@/components/admin/student-detail";

export const metadata = { title: "Student" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudentDetail key={id} id={id} />;
}
