import { requireViewer } from "@/server/auth/session";
import { ok, withErrors } from "@/server/http";
import { expenseListQuery } from "@/shared/contracts";
import { expensesService } from "@/server/modules/expenses/expenses.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const GET = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  const query = expenseListQuery.parse(Object.fromEntries(new URL(req.url).searchParams));
  return ok(await expensesService.ledger((await params).groupId, viewer, query));
});
