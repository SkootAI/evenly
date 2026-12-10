import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { recurringService } from "@/server/modules/recurring/recurring.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const GET = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  return ok(await recurringService.listForGroup((await params).groupId, viewer));
});
