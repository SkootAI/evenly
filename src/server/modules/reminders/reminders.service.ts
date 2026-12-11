import { EmailKind } from "@prisma/client";
import { badRequest, HttpError } from "@/server/http";
import { sendMail } from "@/server/mail";
import type { Viewer } from "@/server/auth/session";
import { simplifyDebts } from "@/shared/debts";
import { formatMoney } from "@/shared/money";
import { isoWeekKey, todayIn } from "@/shared/dates";
import { firstName } from "@/shared/names";
import { groupsService } from "@/server/modules/groups/groups.service";
import { groupNets } from "@/server/modules/balances/balances.repository";
import { overviewService } from "@/server/modules/balances/overview.service";
import { remindersRepository } from "./reminders.repository";
import { appUrl, nudgeEmail, weeklyEmail } from "./reminders.email";
import { planWeeklyReminders } from "./reminders.plan";

/** The weekly email goes out on Monday in India; its week is counted there too. */
const WEEKLY_TIMEZONE = "Asia/Kolkata";
const BATCH = 20;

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

  /**
   * Emails everyone who owes money a list of what they owe, at most once per ISO week. Safe to run twice:
   * each email is claimed (`weekly:{week}:{userId}`) before it is sent, so a second run skips it. A failed
   * send gives its claim back and the run throws at the end, so a pg-boss retry sends only what's missing.
   */
  async sendWeekly(now = new Date(), log: (msg: string) => void = () => {}, only?: { email: string }) {
    const week = isoWeekKey(now, WEEKLY_TIMEZONE);
    const users = await remindersRepository.weeklyRecipients(only?.email);
    const url = appUrl();
    let sent = 0;
    let already = 0;
    let failed = 0;
    for (let i = 0; i < users.length; i += BATCH) {
      const batch = users.slice(i, i + BATCH);
      const owing = await Promise.all(batch.map((user) => overviewService.owing(user)));
      const plans = planWeeklyReminders(batch, new Map(batch.map((user, j) => [user.id, owing[j]])));
      await Promise.all(
        plans.map(async ({ user, lines }) => {
          const key = `weekly:${week}:${user.id}`;
          if (!(await remindersRepository.claim(EmailKind.WEEKLY_REMINDER, key, user.id))) {
            already++;
            return;
          }
          const email = weeklyEmail({ name: firstName(user.name), lines, appUrl: url });
          try {
            await sendMail(user.email, email.subject, email.html, email.text);
          } catch (error) {
            await remindersRepository.release(key);
            failed++;
            log(`weekly: send failed (${errorCode(error)})`);
            return;
          }
          sent++;
          // Outside the try: once the email is out, its claim must stay even if this fails.
          await remindersRepository.markSent(key);
        }),
      );
      log(`weekly ${Math.min(i + BATCH, users.length)}/${users.length}`);
    }
    log(`weekly ${week}: ${sent} sent, ${already} already sent, ${failed} failed`);
    if (failed > 0) throw new Error(`weekly ${week}: ${failed} failed to send; a retry sends only those`);
    return { week, sent, already, failed };
  },
};
