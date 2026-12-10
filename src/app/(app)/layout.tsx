import { requireViewerPage } from "@/server/auth/session";
import { loadCoMembers, loadGroups } from "@/server/loaders";
import { AppActionsProvider } from "@/components/app/app-actions";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewerPage();
  const [groups, people] = await Promise.all([loadGroups(viewer), loadCoMembers(viewer)]);
  return (
    <AppActionsProvider
      viewer={{ id: viewer.id, name: viewer.name, image: viewer.image, timezone: viewer.timezone, currency: viewer.currency }}
      groups={groups.map((g) => ({ id: g.id, name: g.name, emoji: g.emoji, currency: g.currency, kind: g.kind }))}
      people={people}
    >
      <AppShell>{children}</AppShell>
    </AppActionsProvider>
  );
}
