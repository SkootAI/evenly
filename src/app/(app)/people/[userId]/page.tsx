import Link from "next/link";
import { notFound } from "next/navigation";
import { requireViewerPage } from "@/server/auth/session";
import { overviewService } from "@/server/modules/balances/overview.service";
import { HttpError } from "@/server/http";
import { prisma } from "@/server/db";
import { formatMoney } from "@/shared/money";
import { formatDay } from "@/shared/dates";
import { Avatar, firstName } from "@/components/app/avatar";
import { CategoryIcon } from "@/components/app/category-icon";
import { GroupTile } from "@/components/app/group-tile";
import { RemindButton, SettleButton } from "@/components/app/group-buttons";
import { ExpenseLink } from "@/components/app/expense-link";
import { Card, Empty, Section } from "@/components/app/section";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  return { title: user?.name ?? "Person" };
}

export default async function PersonPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const viewer = await requireViewerPage();
  const data = await overviewService.person(viewer, userId).catch((e) => {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  });
  const first = firstName(data.person.name);
  const main = data.balances[0];
  const me = { id: viewer.id, name: viewer.name, image: viewer.image };

  return (
    <div className="space-y-10">
      <header className="rise flex flex-col items-center gap-4 text-center md:flex-row md:items-end md:gap-6 md:text-left">
        <Avatar person={data.person} size="xl" />
        <div className="flex-1">
          <h1 className="display text-4xl md:text-5xl">{data.person.name}</h1>
          {main ? (
            <p className={cn("mt-2 text-sm", main.netMinor > 0 ? "text-owed" : "text-owe")}>
              {main.netMinor > 0 ? `${first} owes you ` : `You owe ${first} `}
              {data.balances.map((b, i) => (
                <span key={b.currency} className="tabular">
                  {i > 0 ? " + " : ""}
                  {formatMoney(b.netMinor, b.currency)}
                </span>
              ))}
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">You&apos;re square</p>
          )}
        </div>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr] lg:gap-12 [&>*]:min-w-0">
        <Section title="Shared groups">
          <Card className="divide-y divide-border px-4">
            {data.groups.map((g) => (
              <div key={g.id} className="flex items-center gap-3 py-3">
                <Link href={`/groups/${g.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <GroupTile emoji={g.emoji} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{g.name}</span>
                    <span
                      className={cn(
                        "tabular block text-xs",
                        g.netMinor > 0 ? "text-owed" : g.netMinor < 0 ? "text-owe" : "text-muted-foreground",
                      )}
                    >
                      {g.netMinor === 0 ? "square" : `${formatMoney(g.netMinor, g.currency)} ${g.netMinor > 0 ? "owed to you" : "you owe"}`}
                    </span>
                  </span>
                </Link>
                {g.netMinor > 0 ? <RemindButton groupId={g.id} person={data.person} className="h-8 rounded-full px-3 text-xs" /> : null}
                {g.netMinor !== 0 ? (
                  <SettleButton
                    groupId={g.id}
                    from={g.netMinor > 0 ? data.person : me}
                    to={g.netMinor > 0 ? me : data.person}
                    amountMinor={Math.abs(g.netMinor)}
                    variant={g.netMinor < 0 ? "default" : "outline"}
                    className="h-8 rounded-full px-3 text-xs"
                  >
                    Settle
                  </SettleButton>
                ) : null}
              </div>
            ))}
          </Card>
        </Section>

        <Section title="Between you">
          {data.expenses.length === 0 ? (
            <Card>
              <Empty title="Nothing shared yet" />
            </Card>
          ) : (
            <ul className="divide-y divide-border">
              {data.expenses.map((e) => (
                <li key={e.id}>
                  <ExpenseLink
                    expenseId={e.id}
                    className="flex w-full items-center gap-3 rounded-2xl px-1 py-3 text-left transition-colors hover:bg-muted/60 md:px-3"
                  >
                    <CategoryIcon category={e.category} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm">{e.description}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {formatDay(new Date(`${e.date}T00:00:00Z`))} · {e.group.emoji} {e.group.name} ·{" "}
                        {e.paidByViewer ? "you paid" : `${first} paid`}
                      </span>
                    </span>
                    <span className={cn("tabular text-sm", e.betweenMinor > 0 ? "text-owed" : "text-owe")}>
                      {formatMoney(e.betweenMinor, e.currency)}
                    </span>
                  </ExpenseLink>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
