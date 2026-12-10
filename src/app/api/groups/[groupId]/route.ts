import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { groupUpdateInput } from "@/shared/contracts";
import { groupsService } from "@/server/modules/groups/groups.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const GET = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  return ok(await groupsService.getDetail((await params).groupId, viewer));
});

export const PATCH = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  await groupsService.update((await params).groupId, await parseBody(req, groupUpdateInput), viewer);
  return ok({ ok: true });
});
