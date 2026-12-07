import { EditAssignment } from "@/components/cr/edit-assignment";

export const metadata = { title: "Edit assignment" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditAssignment id={id} />;
}
