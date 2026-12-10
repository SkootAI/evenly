import "server-only";
import { cache } from "react";
import { prisma } from "@/server/db";
import type { Viewer } from "@/server/auth/session";
import { groupsService } from "@/server/modules/groups/groups.service";
import { personSelect, toPerson } from "@/server/modules/people/person.mapper";

/** Per-request caches so the layout and the page can share one query. */
export const loadGroups = cache((viewer: Viewer) => groupsService.listForViewer(viewer));

export const loadCoMembers = cache(async (viewer: Viewer) => {
  const groupIds = await groupsService.groupIdsForViewer(viewer.id);
  const users = await prisma.user.findMany({
    where: { id: { not: viewer.id }, memberships: { some: { groupId: { in: groupIds }, leftAt: null } } },
    select: personSelect,
    orderBy: { name: "asc" },
  });
  return users.map(toPerson);
});
