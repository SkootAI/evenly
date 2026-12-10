import { requireViewerPage } from "@/server/auth/session";
import { activityService } from "@/server/modules/activity/activity.service";
import { ActivityFeed } from "@/components/app/activity-feed";

export const metadata = { title: "Activity" };

export default async function GroupActivityPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const viewer = await requireViewerPage();
  const page = await activityService.listForGroup(groupId, viewer);
  return (
    <div className="max-w-2xl">
      <ActivityFeed
        now={new Date().toISOString()}
        initial={page.items}
        nextCursor={page.nextCursor}
        endpoint={`/api/groups/${groupId}/activity`}
        showGroup={false}
      />
    </div>
  );
}
