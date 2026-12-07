import { TaskDetail } from "@/components/student/task-detail";

export const metadata = { title: "Assignment" };

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TaskDetail id={id} />;
}
