import { requireViewerPage } from "@/server/auth/session";
import { activityService } from "@/server/modules/activity/activity.service";
import { ActivityFeed } from "@/components/app/activity-feed";
import { Empty } from "@/components/app/section";

export const metadata = { title: "Activity" };

export default async function ActivityPage() {
  const viewer = await requireViewerPage();
  const page = await activityService.listForViewer(viewer);
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <h1 className="display text-5xl">Activity</h1>
      {page.items.length ? (
        <ActivityFeed now={new Date().toISOString()} initial={page.items} nextCursor={page.nextCursor} endpoint="/api/activity" />
      ) : (
        <Empty title="Quiet so far" />
      )}
    </div>
  );
}
