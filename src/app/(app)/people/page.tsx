import Link from "next/link";
import { requireViewerPage } from "@/server/auth/session";
import { overviewService } from "@/server/modules/balances/overview.service";
import { formatMoney } from "@/shared/money";
import { Avatar } from "@/components/app/avatar";
import { Card, Empty, Section } from "@/components/app/section";
import { cn } from "@/lib/utils";

export const metadata = { title: "People" };

export default async function PeoplePage() {
  const viewer = await requireViewerPage();
  const { owing, square } = await overviewService.people(viewer);
  return (
    <div className="space-y-10">
      <h1 className="display text-5xl">People</h1>
      <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr] lg:gap-12 [&>*]:min-w-0">
        <Section title="Open balances">
          {owing.length === 0 ? (
            <Card>
              <Empty title="All square" />
            </Card>
          ) : (
            <Card className="divide-y divide-border px-2">
              {owing.map((p) => (
                <Link
                  key={p.id}
                  href={`/people/${p.id}`}
                  className="flex items-center gap-3 rounded-2xl px-3 py-3.5 transition-colors hover:bg-muted/60"
                >
                  <Avatar person={p} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{p.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{p.groups.map((g) => `${g.emoji} ${g.name}`).join(" · ")}</p>
                  </div>
                  <div className="space-y-0.5 text-right">
                    {p.balances.map((b) => (
                      <p key={b.currency} className={cn("tabular text-[15px]", b.netMinor > 0 ? "text-owed" : "text-owe")}>
                        {formatMoney(b.netMinor, b.currency)}
                      </p>
                    ))}
                    <p className="text-[11px] text-muted-foreground">{p.balances[0].netMinor > 0 ? "owes you" : "you owe"}</p>
                  </div>
                </Link>
              ))}
            </Card>
          )}
        </Section>
        <Section title="Square">
          <div className="grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-6 lg:grid-cols-4">
            {square.slice(0, 48).map((p) => (
              <Link key={p.id} href={`/people/${p.id}`} className="flex flex-col items-center gap-2 text-center">
                <Avatar person={p} size="lg" />
                <span className="w-full truncate text-xs text-muted-foreground">{p.name.split(" ")[0]}</span>
              </Link>
            ))}
          </div>
          {square.length > 48 ? <p className="text-xs text-muted-foreground">+{square.length - 48} more</p> : null}
        </Section>
      </div>
    </div>
  );
}
