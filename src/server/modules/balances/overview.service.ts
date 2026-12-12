import { prisma } from "@/server/db";
import { notFound } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import type { CounterpartyDTO, GroupSummaryDTO, PersonDTO } from "@/shared/contracts";
import { simplifyDebts } from "@/shared/debts";
import { toDateInput } from "@/shared/dates";
import { personSelect, toPerson } from "@/server/modules/people/person.mapper";
import { groupsService } from "@/server/modules/groups/groups.service";
import { viewerEffect } from "@/server/modules/expenses/expenses.mapper";
import { groupNets, viewerSpendByCategory } from "./balances.repository";

export type CurrencyTotals = { currency: string; owedMinor: number; oweMinor: number };

async function counterparties(viewer: Viewer, groups: GroupSummaryDTO[]): Promise<CounterpartyDTO[]> {
  const nets = await groupNets(groups.map((g) => g.id));
  const byPerson = new Map<string, { balances: Map<string, number>; groups: CounterpartyDTO["groups"] }>();
  for (const g of groups) {
    for (const t of simplifyDebts(nets.get(g.id) ?? new Map())) {
      if (t.from !== viewer.id && t.to !== viewer.id) continue;
      const other = t.from === viewer.id ? t.to : t.from;
      const signed = t.to === viewer.id ? t.amountMinor : -t.amountMinor;
      const entry = byPerson.get(other) ?? { balances: new Map<string, number>(), groups: [] as CounterpartyDTO["groups"] };
      entry.balances.set(g.currency, (entry.balances.get(g.currency) ?? 0) + signed);
      entry.groups.push({ id: g.id, name: g.name, emoji: g.emoji, currency: g.currency, netMinor: signed });
      byPerson.set(other, entry);
    }
  }
  const users = await prisma.user.findMany({ where: { id: { in: [...byPerson.keys()] } }, select: personSelect });
  return users
    .map((u) => {
      const e = byPerson.get(u.id)!;
      return {
        ...toPerson(u),
        balances: [...e.balances].map(([currency, netMinor]) => ({ currency, netMinor })).filter((b) => b.netMinor !== 0),
        groups: e.groups.sort((a, b) => Math.abs(b.netMinor) - Math.abs(a.netMinor)),
      };
    })
    .filter((c) => c.balances.length > 0)
    .sort((a, b) => Math.abs(b.balances[0].netMinor) - Math.abs(a.balances[0].netMinor));
}

function totalsFrom(people: CounterpartyDTO[], preferred: string): CurrencyTotals[] {
  const map = new Map<string, CurrencyTotals>();
  for (const p of people) {
    for (const b of p.balances) {
      const t = map.get(b.currency) ?? { currency: b.currency, owedMinor: 0, oweMinor: 0 };
      if (b.netMinor > 0) t.owedMinor += b.netMinor;
      else t.oweMinor += -b.netMinor;
      map.set(b.currency, t);
    }
  }
  if (!map.has(preferred)) map.set(preferred, { currency: preferred, owedMinor: 0, oweMinor: 0 });
  return [...map.values()].sort((a, b) =>
    a.currency === preferred ? -1 : b.currency === preferred ? 1 : b.owedMinor + b.oweMinor - (a.owedMinor + a.oweMinor),
  );
}

export const overviewService = {
  async home(viewer: Viewer, now = new Date()) {
    const groups = await groupsService.listForViewer(viewer);
    const people = await counterparties(viewer, groups);
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const lastMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const [spend, lastSpend] = await Promise.all([
      viewerSpendByCategory(viewer.id, viewer.currency, monthStart, nextMonth),
      viewerSpendByCategory(viewer.id, viewer.currency, lastMonthStart, monthStart),
    ]);
    return {
      groups,
      people,
      totals: totalsFrom(people, viewer.currency),
      spend: {
        currency: viewer.currency,
        month: toDateInput(monthStart),
        byCategory: spend,
        totalMinor: spend.reduce((a, b) => a + b.totalMinor, 0),
        lastMonthTotalMinor: lastSpend.reduce((a, b) => a + b.totalMinor, 0),
      },
    };
  },

  /** Everyone the viewer owes or is owed by, with the groups it's in. For the weekly reminder. */
  async owing(viewer: Viewer) {
    return counterparties(viewer, await groupsService.listForViewer(viewer));
  },

  async people(viewer: Viewer) {
    const groups = await groupsService.listForViewer(viewer);
    const owing = await counterparties(viewer, groups);
    const memberships = await prisma.membership.findMany({
      where: { groupId: { in: groups.map((g) => g.id) }, leftAt: null, userId: { not: viewer.id } },
      select: { userId: true, groupId: true, user: { select: personSelect } },
    });
    const square = new Map<string, PersonDTO & { groupCount: number }>();
    for (const m of memberships) {
      if (owing.some((o) => o.id === m.userId)) continue;
      const p = square.get(m.userId) ?? { ...toPerson(m.user), groupCount: 0 };
      p.groupCount++;
      square.set(m.userId, p);
    }
    return {
      owing,
      square: [...square.values()].sort((a, b) => b.groupCount - a.groupCount || a.name.localeCompare(b.name)),
    };
  },

  async person(viewer: Viewer, otherId: string) {
    const other = await prisma.user.findUnique({ where: { id: otherId }, select: personSelect });
    if (!other || otherId === viewer.id) throw notFound("Person not found");
    const groups = await groupsService.listForViewer(viewer);
    const shared = await prisma.membership.findMany({
      where: { userId: otherId, leftAt: null, groupId: { in: groups.map((g) => g.id) } },
      select: { groupId: true },
    });
    const sharedIds = new Set(shared.map((s) => s.groupId));
    const sharedGroups = groups.filter((g) => sharedIds.has(g.id));
    const [entry] = (await counterparties(viewer, groups)).filter((c) => c.id === otherId);
    if (sharedGroups.length === 0 && !entry) throw notFound("Person not found");

    const expenses = await prisma.expense.findMany({
      where: {
        groupId: { in: [...sharedIds] },
        deletedAt: null,
        OR: [
          { paidById: viewer.id, shares: { some: { userId: otherId } } },
          { paidById: otherId, shares: { some: { userId: viewer.id } } },
        ],
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 40,
      include: {
        group: { select: { id: true, name: true, emoji: true } },
        shares: { where: { userId: { in: [viewer.id, otherId] } } },
      },
    });

    return {
      person: toPerson(other),
      balances: entry?.balances ?? [],
      groups: sharedGroups.map((g) => ({
        id: g.id,
        name: g.name,
        emoji: g.emoji,
        currency: g.currency,
        netMinor: entry?.groups.find((x) => x.id === g.id)?.netMinor ?? 0,
      })),
      expenses: expenses.map((e) => {
        // Only the part that is between the two of them.
        const theirShare = e.shares.find((s) => s.userId === otherId)?.amountMinor ?? 0;
        const myShare = e.shares.find((s) => s.userId === viewer.id)?.amountMinor ?? 0;
        return {
          id: e.id,
          description: e.description,
          date: toDateInput(e.date),
          category: e.category,
          currency: e.currency,
          amountMinor: e.amountMinor,
          group: e.group,
          paidByViewer: e.paidById === viewer.id,
          betweenMinor: e.paidById === viewer.id ? theirShare : -myShare,
          viewerEffectMinor: viewerEffect(e.amountMinor, e.paidById, myShare, viewer.id),
        };
      }),
    };
  },
};
