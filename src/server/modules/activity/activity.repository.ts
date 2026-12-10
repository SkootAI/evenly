import { Prisma, type ActivityType } from "@prisma/client";
import { prisma } from "@/server/db";
import { personSelect } from "@/server/modules/people/person.mapper";

export type ActivityData = { description?: string; amountMinor?: number; currency?: string; otherUserId?: string; fromUserId?: string };

type Tx = Prisma.TransactionClient;

export const activityRepository = {
  record(
    tx: Tx,
    event: { groupId: string; actorId: string; type: ActivityType; expenseId?: string; settlementId?: string; data?: ActivityData },
  ) {
    return tx.activityEvent.create({
      data: {
        groupId: event.groupId,
        actorId: event.actorId,
        type: event.type,
        expenseId: event.expenseId,
        settlementId: event.settlementId,
        data: (event.data ?? {}) as Prisma.InputJsonObject,
      },
    });
  },

  list(where: Prisma.ActivityEventWhereInput, cursor: { createdAt: Date; id: string } | null, take: number) {
    return prisma.activityEvent.findMany({
      where: cursor
        ? { AND: [where, { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { lt: cursor.id } }] }] }
        : where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
      include: {
        actor: { select: personSelect },
        group: { select: { id: true, name: true, emoji: true } },
      },
    });
  },

  /** Parses the stored snapshot; unknown keys are dropped. */
  parseData(value: Prisma.JsonValue): ActivityData {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const v = value as Record<string, unknown>;
    return {
      description: typeof v.description === "string" ? v.description : undefined,
      amountMinor: typeof v.amountMinor === "number" ? v.amountMinor : undefined,
      currency: typeof v.currency === "string" ? v.currency : undefined,
      otherUserId: typeof v.otherUserId === "string" ? v.otherUserId : undefined,
      fromUserId: typeof v.fromUserId === "string" ? v.fromUserId : undefined,
    };
  },

  lastActivityByGroup(groupIds: string[]) {
    if (groupIds.length === 0) return Promise.resolve([] as { groupId: string; at: Date }[]);
    return prisma.$queryRaw<{ groupId: string; at: Date }[]>`
      SELECT "groupId", MAX("createdAt") AS at FROM activity_event
      WHERE "groupId" IN (${Prisma.join(groupIds)}) GROUP BY "groupId"`;
  },
};
