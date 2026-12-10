import { randomBytes } from "node:crypto";
import { ActivityType, MemberRole } from "@prisma/client";
import { prisma } from "@/server/db";
import { badRequest, forbidden, notFound } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import type { GroupDetailDTO, GroupInput, GroupSummaryDTO, PersonDTO } from "@/shared/contracts";
import { simplifyDebts } from "@/shared/debts";
import { toPerson } from "@/server/modules/people/person.mapper";
import { activityRepository } from "@/server/modules/activity/activity.repository";
import { groupNets, groupTotals } from "@/server/modules/balances/balances.repository";
import { groupsRepository } from "./groups.repository";

export function newInviteCode() {
  return randomBytes(9).toString("base64url");
}

export const groupsService = {
  async requireMember(groupId: string, userId: string) {
    const membership = await groupsRepository.activeMembership(groupId, userId);
    if (!membership) throw notFound("Group not found");
    return membership;
  },

  async requireOwner(groupId: string, userId: string) {
    const membership = await this.requireMember(groupId, userId);
    if (membership.role !== MemberRole.OWNER) throw forbidden("Only the group's owner can do this");
    return membership;
  },

  groupIdsForViewer(userId: string, opts: { includeLeft?: boolean } = {}) {
    return groupsRepository.groupIdsForUser(userId, !!opts.includeLeft);
  },

  async listForViewer(viewer: Viewer): Promise<GroupSummaryDTO[]> {
    const ids = await groupsRepository.groupIdsForUser(viewer.id, false);
    const [groups, nets, last] = await Promise.all([
      groupsRepository.withActiveMembers(ids),
      groupNets(ids),
      activityRepository.lastActivityByGroup(ids),
    ]);
    const lastBy = new Map(last.map((l) => [l.groupId, l.at]));
    return groups
      .map((g) => ({
        id: g.id,
        name: g.name,
        emoji: g.emoji,
        kind: g.kind,
        currency: g.currency,
        memberCount: g.memberships.length,
        members: g.memberships.slice(0, 5).map((m) => toPerson(m.user)),
        viewerNetMinor: nets.get(g.id)?.get(viewer.id) ?? 0,
        lastActivityAt: lastBy.get(g.id)?.toISOString() ?? null,
      }))
      .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""));
  },

  async getDetail(groupId: string, viewer: Viewer): Promise<GroupDetailDTO> {
    const membership = await this.requireMember(groupId, viewer.id);
    const [[group], nets, totals, last] = await Promise.all([
      groupsRepository.withActiveMembers([groupId]),
      groupNets([groupId]),
      groupTotals([groupId]),
      activityRepository.lastActivityByGroup([groupId]),
    ]);
    const net = nets.get(groupId)!;
    const people = new Map<string, PersonDTO>(group.memberships.map((m) => [m.userId, toPerson(m.user)]));
    // Former members who still have a balance stay visible in transfers.
    const missing = [...net.keys()].filter((id) => !people.has(id));
    if (missing.length) {
      const users = await prisma.user.findMany({ where: { id: { in: missing } }, select: { id: true, name: true, image: true } });
      for (const u of users) people.set(u.id, toPerson(u));
    }
    const memberList = group.memberships
      .map((m) => ({ ...toPerson(m.user), role: m.role, netMinor: net.get(m.userId) ?? 0 }))
      .sort((a, b) => (a.id === viewer.id ? -1 : b.id === viewer.id ? 1 : b.netMinor - a.netMinor));
    return {
      id: group.id,
      name: group.name,
      emoji: group.emoji,
      kind: group.kind,
      currency: group.currency,
      inviteCode: group.inviteCode,
      memberCount: group.memberships.length,
      members: group.memberships.slice(0, 5).map((m) => toPerson(m.user)),
      viewerNetMinor: net.get(viewer.id) ?? 0,
      viewerRole: membership.role,
      lastActivityAt: last[0]?.at.toISOString() ?? null,
      memberList,
      transfers: simplifyDebts(net).map((t) => ({ from: people.get(t.from)!, to: people.get(t.to)!, amountMinor: t.amountMinor })),
      totalSpentMinor: totals.get(groupId) ?? 0,
    };
  },

  async create(input: GroupInput, viewer: Viewer) {
    return prisma.$transaction(async (tx) => {
      const group = await tx.group.create({
        data: { ...input, inviteCode: newInviteCode(), createdById: viewer.id },
      });
      await tx.membership.create({ data: { groupId: group.id, userId: viewer.id, role: MemberRole.OWNER } });
      await activityRepository.record(tx, {
        groupId: group.id,
        actorId: viewer.id,
        type: ActivityType.GROUP_CREATED,
        data: { description: group.name },
      });
      return { id: group.id };
    });
  },

  async update(groupId: string, input: Partial<GroupInput>, viewer: Viewer) {
    await this.requireMember(groupId, viewer.id);
    const group = await prisma.group.findUniqueOrThrow({ where: { id: groupId } });
    if (input.currency && input.currency !== group.currency) {
      const used = await prisma.expense.count({ where: { groupId } });
      const settled = await prisma.settlement.count({ where: { groupId } });
      if (used + settled > 0) throw badRequest("The currency can't change once the group has expenses");
    }
    await prisma.$transaction(async (tx) => {
      await tx.group.update({ where: { id: groupId }, data: input });
      await activityRepository.record(tx, {
        groupId,
        actorId: viewer.id,
        type: ActivityType.GROUP_UPDATED,
        data: { description: input.name ?? group.name },
      });
    });
  },

  async preview(code: string) {
    const group = await groupsRepository.byInviteCode(code);
    if (!group) throw notFound("This invite link doesn't work any more");
    return {
      id: group.id,
      name: group.name,
      emoji: group.emoji,
      memberCount: group.memberships.length,
      members: group.memberships.slice(0, 6).map((m) => toPerson(m.user)),
    };
  },

  async join(code: string, viewer: Viewer) {
    const group = await groupsRepository.byInviteCode(code);
    if (!group) throw notFound("This invite link doesn't work any more");
    const existing = await prisma.membership.findUnique({ where: { groupId_userId: { groupId: group.id, userId: viewer.id } } });
    if (existing && !existing.leftAt) return { id: group.id };
    await prisma.$transaction(async (tx) => {
      if (existing) await tx.membership.update({ where: { id: existing.id }, data: { leftAt: null, joinedAt: new Date() } });
      else await tx.membership.create({ data: { groupId: group.id, userId: viewer.id } });
      await activityRepository.record(tx, { groupId: group.id, actorId: viewer.id, type: ActivityType.MEMBER_JOINED });
    });
    return { id: group.id };
  },

  /** Leaving, or removing someone, is only allowed once they're square. */
  async removeMember(groupId: string, userId: string, viewer: Viewer) {
    const self = userId === viewer.id;
    const actor = self ? await this.requireMember(groupId, viewer.id) : await this.requireOwner(groupId, viewer.id);
    const target = self ? actor : await groupsRepository.activeMembership(groupId, userId);
    if (!target) throw notFound("Not a member");
    const net = (await groupNets([groupId])).get(groupId)!.get(userId) ?? 0;
    if (net !== 0) throw badRequest(self ? "Settle up before you leave" : "They need to settle up first");
    await prisma.$transaction(async (tx) => {
      await tx.membership.update({ where: { id: target.id }, data: { leftAt: new Date() } });
      if (target.role === MemberRole.OWNER) {
        const next = await tx.membership.findFirst({ where: { groupId, leftAt: null }, orderBy: { joinedAt: "asc" } });
        if (next) await tx.membership.update({ where: { id: next.id }, data: { role: MemberRole.OWNER } });
      }
      await activityRepository.record(tx, {
        groupId,
        actorId: viewer.id,
        type: ActivityType.MEMBER_LEFT,
        data: self ? {} : { otherUserId: userId },
      });
    });
  },

  async resetInvite(groupId: string, viewer: Viewer) {
    await this.requireOwner(groupId, viewer.id);
    const group = await prisma.group.update({ where: { id: groupId }, data: { inviteCode: newInviteCode() } });
    return { inviteCode: group.inviteCode };
  },

  /** Active members with their profile, for pickers. */
  async members(groupId: string) {
    const [group] = await groupsRepository.withActiveMembers([groupId]);
    return group?.memberships.map((m) => toPerson(m.user)) ?? [];
  },
};
