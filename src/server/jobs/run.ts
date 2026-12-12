/**
 * Runs a job once, now: `npm run job -- recurring|digest|reminders [email]`.
 * An email runs the digest or the weekly reminder for just that person.
 */
import "dotenv/config";
import { recurringService } from "@/server/modules/recurring/recurring.service";
import { digestService } from "@/server/modules/digest/digest.service";
import { remindersService } from "@/server/modules/reminders/reminders.service";
import { todayIn } from "@/shared/dates";
import { prisma } from "@/server/db";

const log = (msg: string) => console.log(msg);

async function main() {
  const name = process.argv[2];
  if (name === "recurring") await recurringService.runDue(new Date(`${todayIn("Asia/Kolkata")}T00:00:00Z`), log);
  else if (name === "digest") await digestService.sendMonthly(new Date(), log, process.argv[3] ? { email: process.argv[3] } : undefined);
  else if (name === "reminders")
    await remindersService.sendWeekly(new Date(), log, process.argv[3] ? { email: process.argv[3] } : undefined);
  else throw new Error("Usage: npm run job -- recurring|digest|reminders [email]");
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
