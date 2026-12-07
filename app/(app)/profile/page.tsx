import { ProfileView } from "@/components/student/profile-view";
import { PREVIEW_CLASSES } from "@/lib/preview/data";

export const metadata = { title: "Profile" };

export default function ProfilePage() {
  return <ProfileView classes={PREVIEW_CLASSES} />;
}
