import { prisma } from "@/server/db";
import { personSelect } from "@/server/modules/people/person.mapper";

export const groupsRepository = {
  activeMembership(groupId: string, userId: string) {
    return prisma.membership.findFirst({ where: { groupId, userId, leftAt: null } });
  },

  async groupIdsForUser(userId: string, includeLeft: boolean) {
    const rows = await prisma.membership.findMany({
      where: { userId, ...(includeLeft ? {} : { leftAt: null }) },
      select: { groupId: true },
    });
    return rows.map((r) => r.groupId);
  },

  withActiveMembers(groupIds: string[]) {
    return prisma.group.findMany({
      where: { id: { in: groupIds } },
      include: {
        memberships: {
          where: { leftAt: null },
          orderBy: { joinedAt: "asc" },
          include: { user: { select: personSelect } },
        },
      },
    });
  },

  byInviteCode(code: string) {
    return prisma.group.findUnique({
      where: { inviteCode: code },
      include: {
        memberships: { where: { leftAt: null }, orderBy: { joinedAt: "asc" }, include: { user: { select: personSelect } } },
      },
    });
  },
};
