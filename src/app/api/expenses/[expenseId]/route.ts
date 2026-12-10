import { requireViewer } from "@/server/auth/session";
import { ok, parseBody, withErrors } from "@/server/http";
import { expenseInput } from "@/shared/contracts";
import { expensesService } from "@/server/modules/expenses/expenses.service";

type Ctx = { params: Promise<{ expenseId: string }> };

export const GET = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  return ok(await expensesService.get((await params).expenseId, viewer));
});

export const PUT = withErrors<Ctx>(async (req, { params }) => {
  const viewer = await requireViewer();
  await expensesService.update((await params).expenseId, await parseBody(req, expenseInput), viewer);
  return ok({ ok: true });
});

export const DELETE = withErrors<Ctx>(async (_req, { params }) => {
  const viewer = await requireViewer();
  await expensesService.remove((await params).expenseId, viewer);
  return ok({ ok: true });
});
