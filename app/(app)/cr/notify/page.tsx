import { SendNotification } from "@/components/cr/send-notification";

export const metadata = { title: "Send notification" };

export default async function Page({ searchParams }: { searchParams: Promise<{ assignment?: string; student?: string }> }) {
  const { assignment, student } = await searchParams;
  return <SendNotification key={`${assignment}-${student}`} assignmentId={assignment} studentId={student} />;
}
