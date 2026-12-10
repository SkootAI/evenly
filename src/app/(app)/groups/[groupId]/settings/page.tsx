import { requireViewerPage } from "@/server/auth/session";
import { groupsService } from "@/server/modules/groups/groups.service";
import { recurringService } from "@/server/modules/recurring/recurring.service";
import { prisma } from "@/server/db";
import { GroupSettings } from "@/components/app/group-settings";

export const metadata = { title: "Settings" };

export default async function GroupSettingsPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const viewer = await requireViewerPage();
  const [group, recurring, used] = await Promise.all([
    groupsService.getDetail(groupId, viewer),
    recurringService.listForGroup(groupId, viewer),
    prisma.expense.count({ where: { groupId } }).then(async (n) => n + (await prisma.settlement.count({ where: { groupId } }))),
  ]);
  return <GroupSettings group={group} recurring={recurring} currencyLocked={used > 0} />;
}
