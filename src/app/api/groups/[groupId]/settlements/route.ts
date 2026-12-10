import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { settlementInput } from "@/shared/contracts";
import { settlementsService } from "@/server/modules/settlements/settlements.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const POST = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  return ok(await settlementsService.create((await params).groupId, await parseBody(req, settlementInput), viewer), 201);
});
