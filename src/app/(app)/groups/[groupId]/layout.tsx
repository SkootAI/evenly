import { notFound } from "next/navigation";
import { getViewer, requireViewerPage } from "@/server/auth/session";
import { groupsService } from "@/server/modules/groups/groups.service";
import { HttpError } from "@/server/http";
import { formatMoney } from "@/shared/money";
import { GroupTile } from "@/components/app/group-tile";
import { AvatarStack } from "@/components/app/avatar";
import { AddExpenseButton, CopyInviteButton, SettleButton } from "@/components/app/group-buttons";
import { GroupTabs } from "@/components/app/group-tabs";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const viewer = await getViewer();
  if (!viewer) return {};
  const group = await groupsService.getDetail(groupId, viewer).catch(() => null);
  return group ? { title: { template: `%s · ${group.name}`, default: group.name } } : {};
}

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const viewer = await requireViewerPage(`/groups/${groupId}`);
  const group = await groupsService.getDetail(groupId, viewer).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  const mine = group.transfers.find((t) => t.from.id === viewer.id || t.to.id === viewer.id);
  const net = group.viewerNetMinor;

  return (
    <div className="space-y-8">
      <header className="rise flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="flex items-center gap-4">
          <GroupTile emoji={group.emoji} size="lg" />
          <div className="min-w-0">
            <h1 className="display truncate text-4xl md:text-5xl">{group.name}</h1>
            <div className="mt-2 flex items-center gap-2.5 text-sm text-muted-foreground">
              <AvatarStack people={group.members} total={group.memberCount} size="xs" max={5} />
              <span>
                {group.memberCount} {group.memberCount === 1 ? "person" : "people"}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "tabular mr-1 rounded-full px-3.5 py-2 text-sm",
              net > 0 ? "bg-owed-soft text-owed" : net < 0 ? "bg-owe-soft text-owe" : "bg-muted text-muted-foreground",
            )}
          >
            {net === 0 ? "You're square" : `${net > 0 ? "Owed" : "You owe"} ${formatMoney(net, group.currency)}`}
          </span>
          {mine ? <SettleButton groupId={group.id} from={mine.from} to={mine.to} amountMinor={mine.amountMinor} /> : null}
          <CopyInviteButton code={group.inviteCode} />
          <AddExpenseButton groupId={group.id} className="hidden h-10 rounded-full px-4 md:inline-flex" />
        </div>
      </header>
      <GroupTabs groupId={group.id} />
      {children}
    </div>
  );
}
