import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { expensesService } from "@/server/modules/expenses/expenses.service";

type Ctx = { params: Promise<{ expenseId: string }> };

export const POST = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  await expensesService.restore((await params).expenseId, viewer);
  return ok({ ok: true });
});
