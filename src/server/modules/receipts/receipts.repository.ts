import { prisma } from "@/server/db";
import type { Usage } from "./receipts.extractor";

/** Scans are counted and priced from these rows. They never hold the file or anything read from it. */
export const receiptsRepository = {
  start(userId: string, model: string) {
    return prisma.receiptScan.create({ data: { userId, model }, select: { id: true } });
  },

  countSince(userId: string, since: Date) {
    return prisma.receiptScan.count({ where: { userId, createdAt: { gt: since } } });
  },

  async finish(id: string, ok: boolean, usage?: Usage) {
    await prisma.receiptScan.update({ where: { id }, data: { ok, ...usage } });
  },

  /** Takes back a scan that went over the cap, so it was never made. */
  async remove(id: string) {
    await prisma.receiptScan.delete({ where: { id } });
  },
};
