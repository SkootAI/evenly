import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { settlementsService } from "@/server/modules/settlements/settlements.service";

type Ctx = { params: Promise<{ settlementId: string }> };

export const DELETE = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  await settlementsService.remove((await params).settlementId, viewer);
  return ok({ ok: true });
});
