import { prisma } from "@/server/db";
import { badRequest } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import type { ProfileInput } from "@/shared/contracts";

function isTimezone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const usersService = {
  async updateProfile(input: ProfileInput, viewer: Viewer) {
    if (input.timezone && !isTimezone(input.timezone)) throw badRequest("Unknown timezone");
    await prisma.user.update({ where: { id: viewer.id }, data: input });
  },
};
