import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { activityService } from "@/server/modules/activity/activity.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const GET = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  const cursor = new URL(req.url).searchParams.get("cursor");
  return ok(await activityService.listForGroup((await params).groupId, viewer, cursor));
});
