import { requireViewerPage } from "@/server/auth/session";
import { ProfileSettings } from "@/components/app/profile-settings";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewerPage();
  return <ProfileSettings viewer={viewer} />;
}
