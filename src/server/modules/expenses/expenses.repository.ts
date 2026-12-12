import { Prisma, type Category } from "@prisma/client";
import { prisma } from "@/server/db";
import { personSelect } from "@/server/modules/people/person.mapper";

export type LedgerCursor = { date: Date; createdAt: Date; id: string };
export type LedgerFilter = { q?: string; category?: Category; person?: string };

export const expenseInclude = {
  paidBy: { select: personSelect },
  createdBy: { select: personSelect },
  shares: { include: { user: { select: personSelect } }, orderBy: { amountMinor: "desc" } },
} satisfies Prisma.ExpenseInclude;

export type ExpenseWithRelations = Prisma.ExpenseGetPayload<{ include: typeof expenseInclude }>;

export const expensesRepository = {
  /** One page of a group's expenses and settlements, newest first. */
  async ledgerPage(groupId: string, filter: LedgerFilter, cursor: LedgerCursor | null, take: number) {
    const q = filter.q ? `%${filter.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%` : null;
    const expenseWhere = Prisma.sql`e."groupId" = ${groupId} AND e."deletedAt" IS NULL
      ${q ? Prisma.sql`AND e.description ILIKE ${q}` : Prisma.empty}
      ${filter.category ? Prisma.sql`AND e.category = ${filter.category}::"Category"` : Prisma.empty}
      ${filter.person ? Prisma.sql`AND (e."paidById" = ${filter.person} OR EXISTS (SELECT 1 FROM expense_share s WHERE s."expenseId" = e.id AND s."userId" = ${filter.person}))` : Prisma.empty}`;
    const includeSettlements = !q && !filter.category;
    const settlementWhere = Prisma.sql`t."groupId" = ${groupId} AND t."deletedAt" IS NULL
      ${filter.person ? Prisma.sql`AND (t."fromUserId" = ${filter.person} OR t."toUserId" = ${filter.person})` : Prisma.empty}`;
    const after = cursor
      ? Prisma.sql`WHERE (date, "createdAt", id) < (${cursor.date}::date, ${cursor.createdAt}, ${cursor.id})`
      : Prisma.empty;
    return prisma.$queryRaw<{ kind: "e" | "s"; id: string; date: Date; createdAt: Date }[]>`
      SELECT * FROM (
        SELECT 'e' AS kind, e.id, e.date, e."createdAt" FROM expense e WHERE ${expenseWhere}
        ${includeSettlements ? Prisma.sql`UNION ALL SELECT 's', t.id, t.date, t."createdAt" FROM settlement t WHERE ${settlementWhere}` : Prisma.empty}
      ) x ${after}
      ORDER BY date DESC, "createdAt" DESC, id DESC
      LIMIT ${take}`;
  },

  expensesForRows(ids: string[], viewerId: string) {
    return prisma.expense.findMany({
      where: { id: { in: ids } },
      include: {
        paidBy: { select: personSelect },
        shares: { where: { userId: viewerId }, select: { amountMinor: true } },
        _count: { select: { shares: true } },
      },
    });
  },

  settlementsForRows(ids: string[]) {
    return prisma.settlement.findMany({
      where: { id: { in: ids } },
      include: { fromUser: { select: personSelect }, toUser: { select: personSelect } },
    });
  },

  /** Group total and the viewer's share for each month, for the month headers. */
  async monthTotals(groupId: string, viewerId: string, from: Date, to: Date) {
    const rows = await prisma.$queryRaw<{ month: string; total: bigint; mine: bigint }[]>`
      SELECT to_char(date_trunc('month', e.date), 'YYYY-MM') AS month,
             SUM(e."amountMinor")::bigint AS total,
             COALESCE(SUM((SELECT s."amountMinor" FROM expense_share s WHERE s."expenseId" = e.id AND s."userId" = ${viewerId})), 0)::bigint AS mine
      FROM expense e
      WHERE e."groupId" = ${groupId} AND e."deletedAt" IS NULL AND e.date >= ${from}::date AND e.date <= ${to}::date
      GROUP BY 1`;
    return rows.map((r) => ({ month: r.month, totalMinor: Number(r.total), viewerShareMinor: Number(r.mine) }));
  },

  byId(id: string) {
    return prisma.expense.findUnique({
      where: { id },
      include: { ...expenseInclude, recurringRule: { select: { id: true, active: true } } },
    });
  },

  /** A group's latest non-deleted expenses with who shared them, newest first. */
  recentForSuggestions(groupId: string, take: number) {
    return prisma.expense.findMany({
      where: { groupId, deletedAt: null },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      take,
      select: {
        description: true,
        category: true,
        amountMinor: true,
        paidById: true,
        splitMode: true,
        createdAt: true,
        shares: { select: { userId: true, amountMinor: true, weight: true } },
      },
    });
  },
};
