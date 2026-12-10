import { requireViewerPage } from "@/server/auth/session";
import { expensesService } from "@/server/modules/expenses/expenses.service";
import { groupsService } from "@/server/modules/groups/groups.service";
import { Ledger } from "@/components/app/ledger";

export default async function GroupExpensesPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const viewer = await requireViewerPage();
  const [page, members, group] = await Promise.all([
    expensesService.ledger(groupId, viewer, {}),
    groupsService.members(groupId),
    groupsService.getDetail(groupId, viewer),
  ]);
  return <Ledger groupId={groupId} currency={group.currency} initial={page} members={members} />;
}
