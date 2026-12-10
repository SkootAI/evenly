import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db";

/** Net balance of every member in each group. Positive: is owed. Negative: owes. */
export async function groupNets(groupIds: string[]): Promise<Map<string, Map<string, number>>> {
  const result = new Map<string, Map<string, number>>();
  for (const id of groupIds) result.set(id, new Map());
  if (groupIds.length === 0) return result;
  const ids = Prisma.join(groupIds);
  const rows = await prisma.$queryRaw<{ groupId: string; userId: string; net: bigint }[]>`
    SELECT "groupId", "userId", SUM(delta)::bigint AS net FROM (
      SELECT e."groupId", e."paidById" AS "userId", e."amountMinor"::bigint AS delta
        FROM expense e WHERE e."groupId" IN (${ids}) AND e."deletedAt" IS NULL
      UNION ALL
      SELECT e."groupId", s."userId", -s."amountMinor"::bigint
        FROM expense_share s JOIN expense e ON e.id = s."expenseId"
        WHERE e."groupId" IN (${ids}) AND e."deletedAt" IS NULL
      UNION ALL
      SELECT t."groupId", t."fromUserId", t."amountMinor"::bigint
        FROM settlement t WHERE t."groupId" IN (${ids}) AND t."deletedAt" IS NULL
      UNION ALL
      SELECT t."groupId", t."toUserId", -t."amountMinor"::bigint
        FROM settlement t WHERE t."groupId" IN (${ids}) AND t."deletedAt" IS NULL
    ) x GROUP BY "groupId", "userId"`;
  for (const r of rows) {
    const net = Number(r.net);
    if (net !== 0) result.get(r.groupId)!.set(r.userId, net);
  }
  return result;
}

export async function groupTotals(groupIds: string[]): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map();
  const rows = await prisma.expense.groupBy({
    by: ["groupId"],
    where: { groupId: { in: groupIds }, deletedAt: null },
    _sum: { amountMinor: true },
  });
  return new Map(rows.map((r) => [r.groupId, r._sum.amountMinor ?? 0]));
}

/** The viewer's share of spending by category for a date range, in one currency. */
export async function viewerSpendByCategory(userId: string, currency: string, from: Date, to: Date) {
  const rows = await prisma.$queryRaw<{ category: string; total: bigint }[]>`
    SELECT e.category::text AS category, SUM(s."amountMinor")::bigint AS total
    FROM expense_share s JOIN expense e ON e.id = s."expenseId"
    WHERE s."userId" = ${userId} AND e."deletedAt" IS NULL AND e.currency = ${currency}
      AND e.date >= ${from} AND e.date < ${to}
    GROUP BY e.category ORDER BY total DESC`;
  return rows.map((r) => ({ category: r.category, totalMinor: Number(r.total) }));
}
