import { CalendarView } from "@/components/student/calendar-view";

export const metadata = { title: "Calendar" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  return <CalendarView key={date ?? ""} initialDate={date} />;
}
