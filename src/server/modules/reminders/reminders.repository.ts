import { Prisma, type EmailKind } from "@prisma/client";
import { prisma } from "@/server/db";

export const remindersRepository = {
  /**
   * Claims an email before it is sent. Returns false when the key is already taken:
   * that email was sent, or another run is sending it now.
   */
  async claim(kind: EmailKind, dedupeKey: string, userId: string, about: { groupId?: string; senderId?: string } = {}) {
    try {
      await prisma.emailSend.create({ data: { kind, dedupeKey, userId, ...about } });
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
      throw error;
    }
  },

  async markSent(dedupeKey: string) {
    await prisma.emailSend.update({ where: { dedupeKey }, data: { sentAt: new Date() } });
  },

  /** Gives back a claim whose send failed, so a retry can send it. Never removes a sent one. */
  async release(dedupeKey: string) {
    await prisma.emailSend.deleteMany({ where: { dedupeKey, sentAt: null } });
  },

  recipient(userId: string) {
    return prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, remindersEnabled: true } });
  },

  /** People who may get the weekly email: reminders on and in at least one group. Optionally just one email. */
  weeklyRecipients(email?: string) {
    return prisma.user.findMany({
      where: { remindersEnabled: true, memberships: { some: { leftAt: null } }, ...(email ? { email } : {}) },
      orderBy: { id: "asc" },
    });
  },

  group(groupId: string) {
    return prisma.group.findUniqueOrThrow({ where: { id: groupId }, select: { name: true, currency: true } });
  },
};
