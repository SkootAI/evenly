import { badRequest, HttpError } from "@/server/http";
import type { Viewer } from "@/server/auth/session";
import type { ReceiptDraftDTO } from "@/shared/contracts";
import { MAX_RECEIPT_BYTES, RECEIPT_TOO_LARGE } from "@/shared/receipt";
import { groupsService } from "@/server/modules/groups/groups.service";
import { readReceipt, receiptReader, ReceiptReadError } from "./receipts.extractor";
import { sniffType } from "./receipts.files";
import { receiptsRepository } from "./receipts.repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAILY_LIMIT = 30;

const FAILURES: Record<ReceiptReadError["reason"], [status: number, message: string]> = {
  busy: [503, "Reading receipts is busy right now. Try again in a minute, or enter the details by hand."],
  timeout: [504, "That took too long to read. Try again, or enter the details by hand."],
  cancelled: [499, "Cancelled"],
  failed: [502, "Couldn't read that file. Try again, or enter the details by hand."],
};

function dailyLimit() {
  const limit = Number(process.env.RECEIPT_DAILY_LIMIT || DEFAULT_DAILY_LIMIT);
  return Number.isInteger(limit) && limit >= 0 ? limit : DEFAULT_DAILY_LIMIT;
}

/**
 * Counts a scan against the viewer's cap. The row goes in before the count, so scans sent at the same time
 * can't all slip under it. The cap covers the last 24 hours rather than a calendar day: people set their own
 * timezone, so they could keep moving midnight.
 */
async function startScan(userId: string, model: string) {
  const { id } = await receiptsRepository.start(userId, model);
  const limit = dailyLimit();
  if ((await receiptsRepository.countSince(userId, new Date(Date.now() - DAY_MS))) > limit) {
    await receiptsRepository.remove(id);
    throw new HttpError(429, `You've reached the limit for reading receipts (${limit} in 24 hours). Enter the details by hand.`);
  }
  return id;
}

export const receiptsService = {
  /** Reads a receipt into a draft for the expense form. The file stays in memory: it is never stored or logged, and neither is the draft. */
  async extract(groupId: string, file: File, viewer: Viewer, cancelled: AbortSignal): Promise<ReceiptDraftDTO> {
    await groupsService.requireMember(groupId, viewer.id);
    if (file.size > MAX_RECEIPT_BYTES) throw new HttpError(413, RECEIPT_TOO_LARGE);
    const bytes = await file.bytes();
    const type = sniffType(bytes);
    if (!type) throw badRequest("Use a JPEG, PNG or WebP photo, or a PDF");
    const reader = receiptReader();
    if (!reader) throw new HttpError(503, "Reading receipts isn't set up here. Enter the details by hand.");

    const scanId = await startScan(viewer.id, reader.model);
    try {
      const { draft, usage } = await readReceipt({ type, bytes }, reader, cancelled);
      await receiptsRepository.finish(scanId, true, usage);
      return draft;
    } catch (error) {
      if (!(error instanceof ReceiptReadError)) throw error;
      await receiptsRepository.finish(scanId, false, error.usage);
      if (error.reason !== "cancelled") console.error(`receipt: not read (${error.message})`);
      throw new HttpError(...FAILURES[error.reason]);
    }
  },
};
