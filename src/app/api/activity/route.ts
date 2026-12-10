import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { activityService } from "@/server/modules/activity/activity.service";

export const GET = withErrors(async (req) => {
  const viewer = await requireViewer();
  return ok(await activityService.listForViewer(viewer, new URL(req.url).searchParams.get("cursor")));
});
