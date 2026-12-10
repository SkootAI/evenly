import { prisma } from "@/server/db";
import type { ActivityDTO, PersonDTO } from "@/shared/contracts";
import { toPerson, personSelect } from "@/server/modules/people/person.mapper";
import { activityRepository } from "./activity.repository";
import { groupsService } from "@/server/modules/groups/groups.service";
import type { Viewer } from "@/server/auth/session";

const PAGE = 30;

function encodeCursor(row: { createdAt: Date; id: string }) {
  return `${row.createdAt.toISOString()}_${row.id}`;
}

function decodeCursor(cursor?: string | null) {
  if (!cursor) return null;
  const [at, id] = cursor.split("_");
  const createdAt = new Date(at);
  return id && !Number.isNaN(createdAt.getTime()) ? { createdAt, id } : null;
}

async function hydrate(rows: Awaited<ReturnType<typeof activityRepository.list>>): Promise<ActivityDTO[]> {
  const parsed = rows.map((r) => ({ row: r, data: activityRepository.parseData(r.data) }));
  const otherIds = [...new Set(parsed.flatMap((p) => [p.data.otherUserId, p.data.fromUserId]).filter((x): x is string => !!x))];
  const others = otherIds.length ? await prisma.user.findMany({ where: { id: { in: otherIds } }, select: personSelect }) : [];
  const byId = new Map<string, PersonDTO>(others.map((u) => [u.id, toPerson(u)]));
  return parsed.map(({ row, data }) => ({
    id: row.id,
    type: row.type,
    createdAt: row.createdAt.toISOString(),
    actor: toPerson(row.actor),
    group: row.group,
    description: data.description ?? null,
    amountMinor: data.amountMinor ?? null,
    currency: data.currency ?? null,
    other: data.otherUserId ? (byId.get(data.otherUserId) ?? null) : null,
    from: data.fromUserId ? (byId.get(data.fromUserId) ?? null) : null,
    expenseId: row.expenseId,
  }));
}

export const activityService = {
  async listForViewer(viewer: Viewer, cursor?: string | null) {
    const groupIds = await groupsService.groupIdsForViewer(viewer.id, { includeLeft: true });
    const rows = await activityRepository.list({ groupId: { in: groupIds } }, decodeCursor(cursor), PAGE + 1);
    const page = rows.slice(0, PAGE);
    return { items: await hydrate(page), nextCursor: rows.length > PAGE ? encodeCursor(page[page.length - 1]) : null };
  },

  async listForGroup(groupId: string, viewer: Viewer, cursor?: string | null) {
    await groupsService.requireMember(groupId, viewer.id);
    const rows = await activityRepository.list({ groupId }, decodeCursor(cursor), PAGE + 1);
    const page = rows.slice(0, PAGE);
    return { items: await hydrate(page), nextCursor: rows.length > PAGE ? encodeCursor(page[page.length - 1]) : null };
  },
};
