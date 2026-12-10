import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { groupsService } from "@/server/modules/groups/groups.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const GET = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  const { groupId } = await params;
  await groupsService.requireMember(groupId, viewer.id);
  return ok(await groupsService.members(groupId));
});
