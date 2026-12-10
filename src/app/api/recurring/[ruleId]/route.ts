import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { recurringService } from "@/server/modules/recurring/recurring.service";

type Ctx = { params: Promise<{ ruleId: string }> };

export const DELETE = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  await recurringService.stop((await params).ruleId, viewer);
  return ok({ ok: true });
});
