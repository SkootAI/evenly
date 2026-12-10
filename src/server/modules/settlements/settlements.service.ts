import { ActivityType } from "@prisma/client";
import { prisma } from "@/server/db";
import { badRequest, notFound } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import type { SettlementInput } from "@/shared/contracts";
import { dateOnly } from "@/shared/dates";
import { groupsService } from "@/server/modules/groups/groups.service";
import { activityRepository } from "@/server/modules/activity/activity.repository";

export const settlementsService = {
  async create(groupId: string, input: SettlementInput, viewer: Viewer) {
    await groupsService.requireMember(groupId, viewer.id);
    if (input.fromUserId === input.toUserId) throw badRequest("Pick two different people");
    const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
    const members = await prisma.membership.count({ where: { groupId, userId: { in: [input.fromUserId, input.toUserId] } } });
    if (members !== 2) throw badRequest("Both people have to be in the group");
    return prisma.$transaction(async (tx) => {
      const s = await tx.settlement.create({
        data: {
          groupId,
          fromUserId: input.fromUserId,
          toUserId: input.toUserId,
          amountMinor: input.amountMinor,
          currency: group.currency,
          date: dateOnly(input.date),
          createdById: viewer.id,
        },
      });
      await activityRepository.record(tx, {
        groupId,
        actorId: viewer.id,
        type: ActivityType.SETTLEMENT_ADDED,
        settlementId: s.id,
        data: { amountMinor: s.amountMinor, currency: s.currency, fromUserId: s.fromUserId, otherUserId: s.toUserId },
      });
      return { id: s.id };
    });
  },

  async remove(settlementId: string, viewer: Viewer) {
    const s = await prisma.settlement.findUnique({ where: { id: settlementId } });
    if (!s || s.deletedAt) throw notFound("Payment not found");
    await groupsService.requireMember(s.groupId, viewer.id);
    await prisma.$transaction(async (tx) => {
      await tx.settlement.update({ where: { id: settlementId }, data: { deletedAt: new Date() } });
      await activityRepository.record(tx, {
        groupId: s.groupId,
        actorId: viewer.id,
        type: ActivityType.SETTLEMENT_DELETED,
        settlementId,
        data: { amountMinor: s.amountMinor, currency: s.currency, fromUserId: s.fromUserId, otherUserId: s.toUserId },
      });
    });
  },

  async restore(settlementId: string, viewer: Viewer) {
    const s = await prisma.settlement.findUnique({ where: { id: settlementId } });
    if (!s || !s.deletedAt) throw notFound("Payment not found");
    await groupsService.requireMember(s.groupId, viewer.id);
    await prisma.settlement.update({ where: { id: settlementId }, data: { deletedAt: null } });
  },
};
