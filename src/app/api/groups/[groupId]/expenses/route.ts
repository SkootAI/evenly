import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { expenseInput } from "@/shared/contracts";
import { expensesService } from "@/server/modules/expenses/expenses.service";

type Ctx = { params: Promise<{ groupId: string }> };

export const POST = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  return ok(await expensesService.create((await params).groupId, await parseBody(req, expenseInput), viewer), 201);
});
