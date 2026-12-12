import "dotenv/config";
import { PgBoss } from "pg-boss";
import { QUEUES } from "./queues";
import { recurringService } from "@/server/modules/recurring/recurring.service";
import { digestService } from "@/server/modules/digest/digest.service";
import { remindersService } from "@/server/modules/reminders/reminders.service";
import { todayIn } from "@/shared/dates";

const log = (msg: string) => console.log(`[worker] ${msg}`);

async function main() {
  const boss = new PgBoss(process.env.DATABASE_URL!);
  boss.on("error", (e) => console.error("[worker]", e));
  await boss.start();

  await boss.createQueue(QUEUES.recurring, { retryLimit: 3, retryDelay: 60, expireInSeconds: 15 * 60 });
  await boss.createQueue(QUEUES.digest, { retryLimit: 2, retryDelay: 300, expireInSeconds: 60 * 60 });
  // Retries slow down from minutes to hourly and go on for about nine hours, so a mail outage doesn't cost the week.
  const reminders = { retryLimit: 12, retryDelay: 300, retryBackoff: true, retryDelayMax: 60 * 60, expireInSeconds: 60 * 60 };
  await boss.createQueue(QUEUES.reminders, reminders);
  // createQueue leaves a queue that already exists as it was.
  await boss.updateQueue(QUEUES.reminders, reminders);

  // Recurring expenses: hourly, so a new day is picked up soon after midnight in India.
  await boss.schedule(QUEUES.recurring, "5 * * * *", null, { tz: "Asia/Kolkata" });
  // Digest: 9am on the 1st.
  await boss.schedule(QUEUES.digest, "0 9 1 * *", null, { tz: "Asia/Kolkata" });
  // Settle-up reminders: 10am on Mondays, or once a worker is back if none was running then.
  await boss.schedule(QUEUES.reminders, "0 10 * * 1", null, { tz: "Asia/Kolkata", missed: "once" });

  await boss.work(QUEUES.recurring, async () => {
    await recurringService.runDue(new Date(`${todayIn("Asia/Kolkata")}T00:00:00Z`), log);
  });
  await boss.work(QUEUES.digest, async () => {
    await digestService.sendMonthly(new Date(), log);
  });
  await boss.work(QUEUES.reminders, async () => {
    await remindersService.sendWeekly(new Date(), log);
  });

  log("ready");
  const stop = async () => {
    log("stopping");
    await boss.stop({ graceful: true });
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
