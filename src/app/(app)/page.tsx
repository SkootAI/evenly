import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { requireViewerPage } from "@/server/auth/session";
import { overviewService } from "@/server/modules/balances/overview.service";
import { activityService } from "@/server/modules/activity/activity.service";
import { CATEGORY_META, type Category } from "@/shared/categories";
import { formatMoney } from "@/shared/money";
import { formatMonth } from "@/shared/dates";
import { Avatar } from "@/components/app/avatar";
import { BigMoney } from "@/components/app/money";
import { CategoryDonut } from "@/components/app/donut";
import { categoryColor } from "@/components/app/category-icon";
import { GroupTile } from "@/components/app/group-tile";
import { ActivityFeed } from "@/components/app/activity-feed";
import { Card, Section } from "@/components/app/section";
import { Welcome } from "@/components/app/welcome";
import { cn } from "@/lib/utils";

export const metadata = { title: "Home" };

export default async function HomePage() {
  const viewer = await requireViewerPage();
  const [home, activity] = await Promise.all([overviewService.home(viewer), activityService.listForViewer(viewer)]);

  if (home.groups.length === 0) return <Welcome name={viewer.name} />;

  const [main, ...otherTotals] = home.totals;
  const net = main.owedMinor - main.oweMinor;
  const span = main.owedMinor + main.oweMinor;
  const spend = home.spend;
  const delta =
    spend.lastMonthTotalMinor > 0 ? Math.round(((spend.totalMinor - spend.lastMonthTotalMinor) / spend.lastMonthTotalMinor) * 100) : null;

  return (
    <div className="grid gap-10 lg:grid-cols-[1.45fr_1fr] lg:gap-12 [&>*]:min-w-0">
      <div className="space-y-10">
        {/* Balance */}
        <section className="rise">
          <p className="eyebrow">{net > 0 ? "Owed to you" : net < 0 ? "You owe" : "Balance"}</p>
          <p className={cn("display mt-3 text-[4.5rem] md:text-[5.5rem]", net === 0 && "text-muted-foreground")}>
            <BigMoney minor={net} currency={main.currency} />
          </p>
          {net === 0 && span === 0 ? <p className="mt-2 text-sm text-muted-foreground">All square</p> : null}
          {span > 0 ? (
            <div className="mt-6 max-w-md space-y-2.5">
              <div className="flex h-1.5 gap-1 overflow-hidden rounded-full">
                {main.owedMinor > 0 ? <div className="rounded-full bg-owed" style={{ flex: main.owedMinor }} /> : null}
                {main.oweMinor > 0 ? <div className="rounded-full bg-owe" style={{ flex: main.oweMinor }} /> : null}
              </div>
              <div className="flex justify-between text-xs">
                <span className="flex items-center gap-1 text-owed">
                  <ArrowDownRight className="size-3.5" /> <span className="tabular">{formatMoney(main.owedMinor, main.currency)}</span>
                </span>
                <span className="flex items-center gap-1 text-owe">
                  <span className="tabular">{formatMoney(main.oweMinor, main.currency)}</span> <ArrowUpRight className="size-3.5" />
                </span>
              </div>
            </div>
          ) : null}
          {otherTotals.length ? (
            <div className="mt-5 flex flex-wrap gap-2">
              {otherTotals.map((t) => {
                const n = t.owedMinor - t.oweMinor;
                return (
                  <span
                    key={t.currency}
                    className={cn(
                      "tabular rounded-full border border-border px-3 py-1 text-xs",
                      n > 0 ? "text-owed" : n < 0 ? "text-owe" : "text-muted-foreground",
                    )}
                  >
                    {formatMoney(n, t.currency)} {n > 0 ? "owed" : n < 0 ? "to pay" : ""}
                  </span>
                );
              })}
            </div>
          ) : null}
        </section>

        {/* People */}
        {home.people.length ? (
          <Section title="Settle up" href="/people">
            <Card className="p-2">
              {home.people.slice(0, 6).map((p) => {
                const b = p.balances[0];
                return (
                  <Link
                    key={p.id}
                    href={`/people/${p.id}`}
                    className="flex items-center gap-3 rounded-2xl px-3 py-3.5 transition-colors hover:bg-muted/60"
                  >
                    <Avatar person={p} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{p.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.groups.length === 1
                          ? `${p.groups[0].emoji}  ${p.groups[0].name}`
                          : `${p.groups.map((g) => g.emoji).join(" ")}  ${p.groups.length} groups`}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={cn("tabular text-[15px]", b.netMinor > 0 ? "text-owed" : "text-owe")}>
                        {formatMoney(b.netMinor, b.currency)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">{b.netMinor > 0 ? "owes you" : "you owe"}</p>
                    </div>
                  </Link>
                );
              })}
            </Card>
          </Section>
        ) : null}

        {/* Groups */}
        <Section title="Groups" href="/groups">
          <div className="grid gap-3 sm:grid-cols-2">
            {home.groups.slice(0, 6).map((g) => (
              <Link key={g.id} href={`/groups/${g.id}`} className="group">
                <Card className="flex items-center gap-3.5 p-4 transition-all group-hover:-translate-y-0.5 group-hover:border-foreground/15">
                  <GroupTile emoji={g.emoji} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{g.name}</p>
                    <p
                      className={cn(
                        "tabular mt-0.5 truncate text-xs",
                        g.viewerNetMinor > 0 ? "text-owed" : g.viewerNetMinor < 0 ? "text-owe" : "text-muted-foreground",
                      )}
                    >
                      {g.viewerNetMinor === 0
                        ? "Square"
                        : `${formatMoney(g.viewerNetMinor, g.currency)} ${g.viewerNetMinor > 0 ? "owed" : "to pay"}`}
                    </p>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </Section>
      </div>

      <div className="space-y-10">
        {/* This month */}
        <Section title={formatMonth(new Date(spend.month + "T00:00:00Z"))}>
          <Card className="p-6">
            <div className="flex items-center gap-6">
              <CategoryDonut
                items={spend.byCategory.map((s) => ({ category: s.category as Category, totalMinor: s.totalMinor }))}
                size={148}
              >
                <span className="display tabular text-xl">
                  {formatMoney(spend.totalMinor, spend.currency, { whole: true, compact: true })}
                </span>
                <span className="mt-1 text-[10px] tracking-wider text-muted-foreground uppercase">your share</span>
              </CategoryDonut>
              <ul className="min-w-0 flex-1 space-y-2">
                {spend.byCategory.slice(0, 5).map((s) => (
                  <li key={s.category} className="flex items-center gap-2 text-xs">
                    <span className="size-2 shrink-0 rounded-full" style={{ background: categoryColor(s.category as Category) }} />
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{CATEGORY_META[s.category as Category].label}</span>
                    <span className="tabular">{formatMoney(s.totalMinor, spend.currency, { compact: true })}</span>
                  </li>
                ))}
                {spend.byCategory.length === 0 ? <li className="text-xs text-muted-foreground">Nothing yet</li> : null}
              </ul>
            </div>
            {delta !== null ? (
              <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
                <span className={cn("tabular", delta > 0 ? "text-owe" : "text-owed")}>
                  {delta > 0 ? "↑" : "↓"} {Math.abs(delta)}%
                </span>{" "}
                vs last month
              </p>
            ) : null}
          </Card>
        </Section>

        <Section title="Recent" href="/activity">
          <ActivityFeed now={new Date().toISOString()} initial={activity.items.slice(0, 7)} nextCursor={null} grouped={false} />
        </Section>
      </div>
    </div>
  );
}
