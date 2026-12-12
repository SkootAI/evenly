import { ActivityType, Prisma } from "@prisma/client";
import { prisma } from "@/server/db";
import { badRequest, notFound } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import type { ExpenseInput, ExpenseListQuery, ExpenseSuggestionDTO, LedgerRowDTO } from "@/shared/contracts";
import { computeSplit } from "@/shared/split";
import { dateOnly, toDateInput } from "@/shared/dates";
import { nextMonthly } from "@/shared/recurrence";
import { buildSuggestions, starterSuggestions, SUGGESTION_HISTORY, wasEveryone } from "@/shared/suggestions";
import { toPerson } from "@/server/modules/people/person.mapper";
import { groupsService } from "@/server/modules/groups/groups.service";
import { groupsRepository } from "@/server/modules/groups/groups.repository";
import { activityRepository } from "@/server/modules/activity/activity.repository";
import { expensesRepository, type LedgerCursor } from "./expenses.repository";
import { toExpenseDTO, viewerEffect } from "./expenses.mapper";

const PAGE = 40;

function encodeCursor(row: { date: Date; createdAt: Date; id: string }) {
  return [toDateInput(row.date), row.createdAt.toISOString(), row.id].join("_");
}

function decodeCursor(cursor?: string): LedgerCursor | null {
  if (!cursor) return null;
  const [d, c, id] = cursor.split("_");
  const date = new Date(`${d}T00:00:00Z`);
  const createdAt = new Date(c);
  if (!id || Number.isNaN(date.getTime()) || Number.isNaN(createdAt.getTime())) return null;
  return { date, createdAt, id };
}

/** Everyone on an expense must be a current member, except people who were already on it. */
async function assertPeople(groupId: string, userIds: string[], allowed: string[] = []) {
  const active = await prisma.membership.findMany({
    where: { groupId, leftAt: null, userId: { in: userIds } },
    select: { userId: true },
  });
  const ok = new Set([...active.map((m) => m.userId), ...allowed]);
  if (userIds.some((id) => !ok.has(id))) throw badRequest("Everyone on an expense has to be in the group");
}

function snapshot(e: { description: string; amountMinor: number; currency: string }) {
  return { description: e.description, amountMinor: e.amountMinor, currency: e.currency };
}

export const expensesService = {
  async ledger(groupId: string, viewer: Viewer, query: ExpenseListQuery) {
    await groupsService.requireMember(groupId, viewer.id);
    const keys = await expensesRepository.ledgerPage(groupId, query, decodeCursor(query.cursor), PAGE + 1);
    const page = keys.slice(0, PAGE);
    const [expenses, settlements] = await Promise.all([
      expensesRepository.expensesForRows(
        page.filter((k) => k.kind === "e").map((k) => k.id),
        viewer.id,
      ),
      expensesRepository.settlementsForRows(page.filter((k) => k.kind === "s").map((k) => k.id)),
    ]);
    const eBy = new Map(expenses.map((e) => [e.id, e]));
    const sBy = new Map(settlements.map((s) => [s.id, s]));
    const rows: LedgerRowDTO[] = page.map((k) => {
      if (k.kind === "e") {
        const e = eBy.get(k.id)!;
        return {
          kind: "expense",
          id: e.id,
          groupId: e.groupId,
          description: e.description,
          amountMinor: e.amountMinor,
          currency: e.currency,
          date: toDateInput(e.date),
          category: e.category,
          splitMode: e.splitMode,
          paidBy: toPerson(e.paidBy),
          participantCount: e._count.shares,
          viewerEffectMinor: viewerEffect(e.amountMinor, e.paidById, e.shares[0]?.amountMinor ?? 0, viewer.id),
          recurring: !!e.recurringRuleId,
        };
      }
      const s = sBy.get(k.id)!;
      return {
        kind: "settlement",
        id: s.id,
        groupId: s.groupId,
        date: toDateInput(s.date),
        amountMinor: s.amountMinor,
        currency: s.currency,
        from: toPerson(s.fromUser),
        to: toPerson(s.toUser),
      };
    });
    const months =
      page.length > 0 && !query.q && !query.category && !query.person
        ? await expensesRepository.monthTotals(
            groupId,
            viewer.id,
            new Date(Date.UTC(page[page.length - 1].date.getUTCFullYear(), page[page.length - 1].date.getUTCMonth(), 1)),
            page[0].date,
          )
        : [];
    return { rows, months, nextCursor: keys.length > PAGE ? encodeCursor(page[page.length - 1]) : null };
  },

  /** What a new expense can be filled in from: the group's usual expenses, or starters for its kind. */
  async suggestions(groupId: string, viewer: Viewer): Promise<ExpenseSuggestionDTO[]> {
    await groupsService.requireMember(groupId, viewer.id);
    const [rows, group] = await Promise.all([
      expensesRepository.recentForSuggestions(groupId, SUGGESTION_HISTORY),
      groupsRepository.withMembershipDates(groupId),
    ]);
    const suggestions = buildSuggestions(
      rows.map(({ shares, createdAt, ...r }) => {
        const peopleIds = shares.map((s) => s.userId);
        return {
          ...r,
          peopleIds,
          everyone: wasEveryone(peopleIds, createdAt, group.memberships),
          // Exact amounts have no weight: the amount is what was entered.
          splitValues: Object.fromEntries(shares.map((s) => [s.userId, s.weight ?? s.amountMinor])),
        };
      }),
      group.memberships.filter((m) => !m.leftAt).map((m) => m.userId),
    );
    return suggestions.length > 0 ? suggestions : starterSuggestions(group.kind);
  },

  async get(expenseId: string, viewer: Viewer) {
    const expense = await expensesRepository.byId(expenseId);
    if (!expense || expense.deletedAt) throw notFound("Expense not found");
    await groupsService.requireMember(expense.groupId, viewer.id);
    return toExpenseDTO(expense, viewer.id);
  },

  async create(groupId: string, input: ExpenseInput, viewer: Viewer) {
    await groupsService.requireMember(groupId, viewer.id);
    const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
    const split = computeSplit(input.splitMode, input.amountMinor, input.people);
    if (!split.ok) throw badRequest(split.error);
    await assertPeople(groupId, [input.paidById, ...split.shares.map((s) => s.userId)]);
    const date = dateOnly(input.date);

    return prisma.$transaction(async (tx) => {
      let recurringRuleId: string | undefined;
      if (input.repeatMonthly) {
        const rule = await tx.recurringRule.create({
          data: {
            groupId,
            description: input.description,
            amountMinor: input.amountMinor,
            category: input.category,
            splitMode: input.splitMode,
            shares: input.people as Prisma.InputJsonArray,
            paidById: input.paidById,
            dayOfMonth: date.getUTCDate(),
            nextRunOn: nextMonthly(date, date.getUTCDate()),
            createdById: viewer.id,
          },
        });
        recurringRuleId = rule.id;
      }
      const expense = await tx.expense.create({
        data: {
          groupId,
          description: input.description,
          amountMinor: input.amountMinor,
          currency: group.currency,
          date,
          category: input.category,
          notes: input.notes || null,
          splitMode: input.splitMode,
          paidById: input.paidById,
          createdById: viewer.id,
          recurringRuleId,
          shares: { create: split.shares },
        },
      });
      await activityRepository.record(tx, {
        groupId,
        actorId: viewer.id,
        type: ActivityType.EXPENSE_ADDED,
        expenseId: expense.id,
        data: snapshot(expense),
      });
      return { id: expense.id };
    });
  },

  async update(expenseId: string, input: ExpenseInput, viewer: Viewer) {
    const existing = await expensesRepository.byId(expenseId);
    if (!existing || existing.deletedAt) throw notFound("Expense not found");
    await groupsService.requireMember(existing.groupId, viewer.id);
    const split = computeSplit(input.splitMode, input.amountMinor, input.people);
    if (!split.ok) throw badRequest(split.error);
    const previous = [existing.paidById, ...existing.shares.map((s) => s.userId)];
    await assertPeople(existing.groupId, [input.paidById, ...split.shares.map((s) => s.userId)], previous);

    await prisma.$transaction(async (tx) => {
      await tx.expenseShare.deleteMany({ where: { expenseId } });
      const expense = await tx.expense.update({
        where: { id: expenseId },
        data: {
          description: input.description,
          amountMinor: input.amountMinor,
          date: dateOnly(input.date),
          category: input.category,
          notes: input.notes || null,
          splitMode: input.splitMode,
          paidById: input.paidById,
          shares: { create: split.shares },
        },
      });
      if (existing.recurringRuleId && input.repeatMonthly === false) {
        await tx.recurringRule.update({ where: { id: existing.recurringRuleId }, data: { active: false } });
      }
      await activityRepository.record(tx, {
        groupId: existing.groupId,
        actorId: viewer.id,
        type: ActivityType.EXPENSE_UPDATED,
        expenseId,
        data: snapshot(expense),
      });
    });
  },

  async remove(expenseId: string, viewer: Viewer) {
    const existing = await prisma.expense.findUnique({ where: { id: expenseId } });
    if (!existing || existing.deletedAt) throw notFound("Expense not found");
    await groupsService.requireMember(existing.groupId, viewer.id);
    await prisma.$transaction(async (tx) => {
      await tx.expense.update({ where: { id: expenseId }, data: { deletedAt: new Date() } });
      await activityRepository.record(tx, {
        groupId: existing.groupId,
        actorId: viewer.id,
        type: ActivityType.EXPENSE_DELETED,
        expenseId,
        data: snapshot(existing),
      });
    });
  },

  async restore(expenseId: string, viewer: Viewer) {
    const existing = await prisma.expense.findUnique({ where: { id: expenseId } });
    if (!existing || !existing.deletedAt) throw notFound("Expense not found");
    await groupsService.requireMember(existing.groupId, viewer.id);
    await prisma.$transaction(async (tx) => {
      await tx.expense.update({ where: { id: expenseId }, data: { deletedAt: null } });
      await activityRepository.record(tx, {
        groupId: existing.groupId,
        actorId: viewer.id,
        type: ActivityType.EXPENSE_RESTORED,
        expenseId,
        data: snapshot(existing),
      });
    });
  },
};
