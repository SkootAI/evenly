import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { groupsService } from "@/server/modules/groups/groups.service";

type Ctx = { params: Promise<{ groupId: string; userId: string }> };

/** Leave the group (your own id) or, as owner, remove someone. */
export const DELETE = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  const { groupId, userId } = await params;
  await groupsService.removeMember(groupId, userId, viewer);
  return ok({ ok: true });
});
