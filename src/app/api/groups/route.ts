import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { groupInput } from "@/shared/contracts";
import { groupsService } from "@/server/modules/groups/groups.service";

export const POST = withErrors(async (req) => {
  const viewer = await requireViewer();
  return ok(await groupsService.create(await parseBody(req, groupInput), viewer), 201);
});
