import { requireViewer } from "@/server/auth/session";
import { ok, parseForm, withErrors } from "@/server/http";
import { receiptInput } from "@/shared/contracts";
import { RECEIPT_TOO_LARGE } from "@/shared/receipt";
import { MAX_UPLOAD_BYTES } from "@/server/modules/receipts/receipts.files";
import { receiptsService } from "@/server/modules/receipts/receipts.service";

/** Reads a receipt, bill or ride screenshot into a draft for the expense form. Nothing read from it is saved. */
export const POST = withErrors(async (req) => {
  const viewer = await requireViewer();
  const { groupId, file } = await parseForm(req, receiptInput, { bytes: MAX_UPLOAD_BYTES, message: RECEIPT_TOO_LARGE });
  return ok(await receiptsService.extract(groupId, file, viewer, req.signal));
});
