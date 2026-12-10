import Link from "next/link";
import { requireViewerPage } from "@/server/auth/session";
import { loadGroups } from "@/server/loaders";
import { formatMoney } from "@/shared/money";
import { GroupTile } from "@/components/app/group-tile";
import { AvatarStack } from "@/components/app/avatar";
import { Card } from "@/components/app/section";
import { NewGroupButton } from "@/components/app/group-buttons";
import { Welcome } from "@/components/app/welcome";
import { cn } from "@/lib/utils";

export const metadata = { title: "Groups" };

export default async function GroupsPage() {
  const viewer = await requireViewerPage();
  const groups = await loadGroups(viewer);
  if (groups.length === 0) return <Welcome name={viewer.name} />;
  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <h1 className="display text-5xl">Groups</h1>
        <NewGroupButton />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className="group">
            <Card className="flex h-full flex-col gap-5 p-5 transition-all group-hover:-translate-y-0.5 group-hover:border-foreground/15">
              <div className="flex items-start justify-between">
                <GroupTile emoji={g.emoji} size="lg" />
                <AvatarStack people={g.members} total={g.memberCount} size="sm" max={4} />
              </div>
              <div>
                <p className="text-[15px] font-medium">{g.name}</p>
                <p
                  className={cn(
                    "tabular mt-1 text-sm",
                    g.viewerNetMinor > 0 ? "text-owed" : g.viewerNetMinor < 0 ? "text-owe" : "text-muted-foreground",
                  )}
                >
                  {g.viewerNetMinor === 0
                    ? "Square"
                    : `${formatMoney(g.viewerNetMinor, g.currency)} ${g.viewerNetMinor > 0 ? "owed to you" : "you owe"}`}
                </p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
