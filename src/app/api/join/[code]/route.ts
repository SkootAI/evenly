import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { groupsService } from "@/server/modules/groups/groups.service";

type Ctx = { params: Promise<{ code: string }> };

export const POST = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  return ok(await groupsService.join((await params).code, viewer));
});
