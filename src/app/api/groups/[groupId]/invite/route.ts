import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { groupsService } from "@/server/modules/groups/groups.service";

type Ctx = { params: Promise<{ groupId: string }> };

/** Replaces the invite link; the old one stops working. */
export const POST = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  return ok(await groupsService.resetInvite((await params).groupId, viewer));
});
