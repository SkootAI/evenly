import { ActivityType, Prisma, type RecurringRule } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/server/db";
import { notFound } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import { computeSplit } from "@/shared/split";
import { nextMonthly } from "@/shared/recurrence";
import { toDateInput } from "@/shared/dates";
import { personSelect, toPerson } from "@/server/modules/people/person.mapper";
import { groupsService } from "@/server/modules/groups/groups.service";
import { activityRepository } from "@/server/modules/activity/activity.repository";

const storedShares = z.array(z.object({ userId: z.string(), value: z.number().int().nullable().optional() }));

function parseShares(rule: RecurringRule) {
  return storedShares.parse(rule.shares);
}

export const recurringService = {
  async listForGroup(groupId: string, viewer: Viewer) {
    await groupsService.requireMember(groupId, viewer.id);
    const rules = await prisma.recurringRule.findMany({
      where: { groupId, active: true },
      include: { paidBy: { select: personSelect } },
      orderBy: { nextRunOn: "asc" },
    });
    return rules.map((r) => ({
      id: r.id,
      description: r.description,
      amountMinor: r.amountMinor,
      category: r.category,
      paidBy: toPerson(r.paidBy),
      nextRunOn: toDateInput(r.nextRunOn),
    }));
  },

  async stop(ruleId: string, viewer: Viewer) {
    const rule = await prisma.recurringRule.findUnique({ where: { id: ruleId } });
    if (!rule) throw notFound("Not found");
    await groupsService.requireMember(rule.groupId, viewer.id);
    await prisma.recurringRule.update({ where: { id: ruleId }, data: { active: false } });
  },

  /**
   * Adds every expense that is due on or before `today`. Safe to run twice: an expense is unique
   * per rule and date, so a retry skips what was already added.
   */
  async runDue(today: Date, log: (msg: string) => void = () => {}) {
    const due = await prisma.recurringRule.findMany({ where: { active: true, nextRunOn: { lte: today } } });
    let added = 0;
    let skipped = 0;
    for (const [i, rule] of due.entries()) {
      let runOn = rule.nextRunOn;
      while (runOn <= today) {
        const group = await prisma.group.findUnique({ where: { id: rule.groupId } });
        const people = parseShares(rule);
        const members = await prisma.membership.findMany({
          where: { groupId: rule.groupId, leftAt: null, userId: { in: [rule.paidById, ...people.map((p) => p.userId)] } },
          select: { userId: true },
        });
        const active = new Set(members.map((m) => m.userId));
        const stillHere = people.filter((p) => active.has(p.userId));
        const split = computeSplit(rule.splitMode, rule.amountMinor, stillHere);
        if (!group || !active.has(rule.paidById) || !split.ok) {
          await prisma.recurringRule.update({ where: { id: rule.id }, data: { active: false } });
          log(`stopped ${rule.id}: its people changed`);
          break;
        }
        try {
          await prisma.$transaction(async (tx) => {
            const expense = await tx.expense.create({
              data: {
                groupId: rule.groupId,
                description: rule.description,
                amountMinor: rule.amountMinor,
                currency: group.currency,
                date: runOn,
                category: rule.category,
                splitMode: rule.splitMode,
                paidById: rule.paidById,
                createdById: rule.createdById,
                recurringRuleId: rule.id,
                shares: { create: split.shares },
              },
            });
            await activityRepository.record(tx, {
              groupId: rule.groupId,
              actorId: rule.createdById,
              type: ActivityType.EXPENSE_ADDED,
              expenseId: expense.id,
              data: { description: expense.description, amountMinor: expense.amountMinor, currency: expense.currency },
            });
          });
          added++;
        } catch (error) {
          if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
          skipped++;
        }
        runOn = nextMonthly(runOn, rule.dayOfMonth);
        await prisma.recurringRule.update({ where: { id: rule.id }, data: { nextRunOn: runOn } });
      }
      if ((i + 1) % 100 === 0) log(`${i + 1}/${due.length} rules`);
    }
    log(`recurring: ${due.length} due, ${added} added, ${skipped} already there`);
    return { due: due.length, added, skipped };
  },
};
