import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { expensesService } from "@/server/modules/expenses/expenses.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const GET = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  return ok(await expensesService.suggestions((await params).groupId, viewer));
});
