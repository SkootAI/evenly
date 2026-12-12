import { ArrowRight } from "lucide-react";
import { requireViewerPage } from "@/server/auth/session";
import { groupsService } from "@/server/modules/groups/groups.service";
import { formatMoney } from "@/shared/money";
import { Avatar, firstName } from "@/components/app/avatar";
import { BigMoney } from "@/components/app/money";
import { RemindButton, SettleButton } from "@/components/app/group-buttons";
import { Card, Empty, Section } from "@/components/app/section";
import { cn } from "@/lib/utils";

export const metadata = { title: "Balances" };

export default async function BalancesPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const viewer = await requireViewerPage();
  const group = await groupsService.getDetail(groupId, viewer);
  const open = group.memberList.filter((m) => m.netMinor !== 0);
  const square = group.memberList.filter((m) => m.netMinor === 0);
  const max = Math.max(1, ...open.map((m) => Math.abs(m.netMinor)));
  const name = (p: { id: string; name: string }) => (p.id === viewer.id ? "You" : firstName(p.name));
  const transfers = [...group.transfers].sort((a, b) => {
    const mine = (t: typeof a) => (t.from.id === viewer.id || t.to.id === viewer.id ? 0 : 1);
    return mine(a) - mine(b) || b.amountMinor - a.amountMinor;
  });

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-12 [&>*]:min-w-0">
      <Section title="Who pays whom">
        {transfers.length === 0 ? (
          <Card>
            <Empty title="Everyone's square" />
          </Card>
        ) : (
          <div className="space-y-3">
            {transfers.slice(0, 40).map((t) => {
              const involved = t.from.id === viewer.id || t.to.id === viewer.id;
              const owed = t.to.id === viewer.id;
              return (
                // With two buttons the names don't fit beside them on phones, so the buttons go on a second line there.
                <Card
                  key={`${t.from.id}-${t.to.id}`}
                  className={cn("flex items-center gap-3 p-4", owed && "max-sm:flex-wrap", involved && "border-foreground/20")}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <Avatar person={t.from} size="sm" />
                    <span className="truncate text-sm">{name(t.from)}</span>
                    <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                    <Avatar person={t.to} size="sm" />
                    <span className="truncate text-sm">{name(t.to)}</span>
                  </div>
                  <span className={cn("tabular text-[15px]", owed ? "text-owed" : involved ? "text-owe" : "")}>
                    {formatMoney(t.amountMinor, group.currency)}
                  </span>
                  <div className={cn("flex items-center gap-3", owed && "max-sm:w-full max-sm:justify-end")}>
                    {owed ? <RemindButton groupId={group.id} person={t.from} className="h-8 rounded-full px-3 text-xs" /> : null}
                    <SettleButton
                      groupId={group.id}
                      from={t.from}
                      to={t.to}
                      amountMinor={t.amountMinor}
                      variant={involved ? "default" : "ghost"}
                      className="h-8 rounded-full px-3 text-xs"
                    >
                      Settle
                    </SettleButton>
                  </div>
                </Card>
              );
            })}
            {transfers.length > 40 ? <p className="text-center text-xs text-muted-foreground">+{transfers.length - 40} more</p> : null}
          </div>
        )}
      </Section>

      <Section title="Balances">
        <Card className="p-5">
          <div className="mb-5 flex items-baseline justify-between border-b border-border pb-4">
            <span className="text-sm text-muted-foreground">Spent together</span>
            <BigMoney minor={group.totalSpentMinor} currency={group.currency} className="display text-3xl" />
          </div>
          <ul className="space-y-3.5">
            {open.slice(0, 60).map((m) => {
              const w = (Math.abs(m.netMinor) / max) * 50;
              return (
                <li
                  key={m.id}
                  className="grid grid-cols-[minmax(0,6.5rem)_1fr_5.5rem] items-center gap-3 md:grid-cols-[minmax(0,8rem)_1fr_6.5rem]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar person={m} size="xs" />
                    <span className="truncate text-sm">{name(m)}</span>
                  </span>
                  <span className="relative flex h-6 items-center">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
                    <span
                      className={cn("absolute h-1.5 rounded-full", m.netMinor > 0 ? "bg-owed" : "bg-owe")}
                      style={m.netMinor > 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
                    />
                  </span>
                  <span className={cn("tabular text-right text-xs", m.netMinor > 0 ? "text-owed" : "text-owe")}>
                    {formatMoney(m.netMinor, group.currency)}
                  </span>
                </li>
              );
            })}
          </ul>
          {square.length ? (
            <div className="mt-5 flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
              <span className="flex -space-x-1.5">
                {square.slice(0, 5).map((m) => (
                  <Avatar key={m.id} person={m} size="xs" className="ring-2 ring-card" />
                ))}
              </span>
              {square.length} square
            </div>
          ) : null}
        </Card>
      </Section>
    </div>
  );
}
