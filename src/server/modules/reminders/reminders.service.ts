import { EmailKind } from "@prisma/client";
import { badRequest, HttpError } from "@/server/http";
import { sendMail } from "@/server/mail";
import type { Viewer } from "@/server/auth/session";
import { simplifyDebts } from "@/shared/debts";
import { formatMoney } from "@/shared/money";
import { todayIn } from "@/shared/dates";
import { firstName } from "@/shared/names";
import { groupsService } from "@/server/modules/groups/groups.service";
import { groupNets } from "@/server/modules/balances/balances.repository";
import { remindersRepository } from "./reminders.repository";
import { appUrl, nudgeEmail } from "./reminders.email";

/** For logs: the error's code or name, never its message (it can contain the recipient's address). */
function errorCode(error: unknown) {
  if (!(error instanceof Error)) return "unknown";
  return (error as Error & { code?: string }).code ?? error.name;
}

export const remindersService = {
  /**
   * Emails someone who owes the viewer in this group. At most once per pair, per group, per day in the
   * viewer's timezone: the key is claimed before sending and given back only if the send fails.
   */
  async nudge(groupId: string, toUserId: string, viewer: Viewer) {
    await groupsService.requireMember(groupId, viewer.id);
    const net = (await groupNets([groupId])).get(groupId)!;
    const owed = simplifyDebts(net).find((t) => t.from === toUserId && t.to === viewer.id);
    if (!owed) throw badRequest("They don't owe you anything here");

    const [recipient, group] = await Promise.all([remindersRepository.recipient(toUserId), remindersRepository.group(groupId)]);
    if (!recipient.remindersEnabled) throw badRequest(`${firstName(recipient.name)} has turned off reminder emails`);

    const key = `nudge:${groupId}:${viewer.id}:${toUserId}:${todayIn(viewer.timezone)}`;
    const claimed = await remindersRepository.claim(EmailKind.NUDGE, key, toUserId, { groupId, senderId: viewer.id });
    if (!claimed) throw new HttpError(409, "Already reminded today");

    const email = nudgeEmail({
      senderName: firstName(viewer.name),
      amount: formatMoney(owed.amountMinor, group.currency),
      groupName: group.name,
      groupId,
      appUrl: appUrl(),
    });
    try {
      await sendMail(recipient.email, email.subject, email.html, email.text);
    } catch (error) {
      await remindersRepository.release(key);
      console.error(`nudge: send failed (${errorCode(error)})`);
      throw new HttpError(502, "Couldn't send the email. Try again.");
    }
    await remindersRepository.markSent(key);
    return { ok: true };
  },
};
