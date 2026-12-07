import { TasksView } from "@/components/student/tasks-view";

export const metadata = { title: "Assignments" };

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  // key: a new search from the top bar resets the page's filter state
  return <TasksView key={q ?? ""} initialQuery={q ?? ""} />;
}
