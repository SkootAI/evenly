import { prisma } from "@/server/db";
import { sendMail } from "@/server/mail";
import { CATEGORY_META, type Category } from "@/shared/categories";
import { formatMoney } from "@/shared/money";
import { formatMonth } from "@/shared/dates";
import { overviewService } from "@/server/modules/balances/overview.service";
import { viewerSpendByCategory } from "@/server/modules/balances/balances.repository";

const BATCH = 20;

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export const digestService = {
  /** Emails everyone who wants it a summary of last month. `now` is any moment in the month after. */
  async sendMonthly(now = new Date(), log: (msg: string) => void = () => {}, only?: { email: string }) {
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const users = await prisma.user.findMany({
      where: { digestEnabled: true, memberships: { some: { leftAt: null } }, ...(only ? { email: only.email } : {}) },
      orderBy: { id: "asc" },
    });
    const appUrl = (process.env.BETTER_AUTH_URL ?? "").replace(/\/$/, "");
    let sent = 0;
    for (let i = 0; i < users.length; i += BATCH) {
      await Promise.all(
        users.slice(i, i + BATCH).map(async (user) => {
          const viewer = { ...user };
          const [spend, home] = await Promise.all([
            viewerSpendByCategory(user.id, user.currency, from, to),
            overviewService.home(viewer, now),
          ]);
          const total = spend.reduce((a, b) => a + b.totalMinor, 0);
          const main = home.totals[0];
          if (total === 0 && main.owedMinor === 0 && main.oweMinor === 0) return;
          const month = formatMonth(from, now);
          const money = (m: number) => formatMoney(m, user.currency);
          const rows = spend
            .slice(0, 4)
            .map(
              (s) =>
                `<tr><td style="padding:6px 0;color:#5f5a50">${CATEGORY_META[s.category as Category].label}</td><td style="padding:6px 0;text-align:right">${money(s.totalMinor)}</td></tr>`,
            )
            .join("");
          const html = `<div style="background:#f6f3ec;padding:32px"><div style="max-width:480px;margin:auto;background:#fffdf8;border:1px solid #e7e1d4;border-radius:16px;padding:32px;font-family:-apple-system,Segoe UI,sans-serif;color:#1b1a17">
<p style="margin:0;color:#8a826f;font-size:12px;letter-spacing:.12em;text-transform:uppercase">${escape(month)}</p>
<p style="margin:8px 0 24px;font-size:40px;font-weight:500;letter-spacing:-0.03em">${money(total)}</p>
<table style="width:100%;font-size:14px;border-collapse:collapse">${rows}</table>
<hr style="border:none;border-top:1px solid #e7e1d4;margin:24px 0">
<p style="margin:0;font-size:14px">Owed to you <b style="color:#2f6b4f">${money(main.owedMinor)}</b> · You owe <b style="color:#a3482f">${money(main.oweMinor)}</b></p>
<p style="margin:28px 0 0"><a href="${appUrl}" style="background:#1b1a17;color:#fffdf8;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:14px">Open Evenly</a></p>
</div></div>`;
          const text = `${month}: ${money(total)} spent. Owed to you ${money(main.owedMinor)}, you owe ${money(main.oweMinor)}. ${appUrl}`;
          await sendMail(user.email, `Your ${month} on Evenly`, html, text);
          sent++;
        }),
      );
      log(`digest ${Math.min(i + BATCH, users.length)}/${users.length}`);
    }
    log(`digest: ${sent} sent`);
    return { sent };
  },
};
