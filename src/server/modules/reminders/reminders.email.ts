import { formatMoney } from "@/shared/money";
import type { WeeklyLine } from "./reminders.plan";

function escape(s: string) {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Names go into the subject line, so they must stay on one line. */
function oneLine(s: string) {
  return s.replace(/\s+/g, " ").trim();
}

export function appUrl() {
  return (process.env.BETTER_AUTH_URL ?? "").replace(/\/$/, "");
}

/** Goes through sign-in, which sends signed-in people straight on and brings everyone else to the page afterwards. */
function pageUrl(appUrl: string, path: string) {
  return `${appUrl}/sign-in?next=${path}`;
}

/** "Asha reminded you: you owe ₹600 in Flat 3B", with a link to settle up and one to turn these off. */
export function nudgeEmail(p: { senderName: string; amount: string; groupName: string; groupId: string; appUrl: string }) {
  const sender = oneLine(p.senderName);
  const group = oneLine(p.groupName);
  const settleUrl = pageUrl(p.appUrl, `/groups/${p.groupId}/balances`);
  const settingsUrl = pageUrl(p.appUrl, "/settings");
  const subject = `${sender} reminded you: you owe ${p.amount} in ${group}`;
  const html = `<div style="background:#f6f3ec;padding:32px"><div style="max-width:480px;margin:auto;background:#fffdf8;border:1px solid #e7e1d4;border-radius:16px;padding:32px;font-family:-apple-system,Segoe UI,sans-serif;color:#1b1a17">
<p style="margin:0;color:#8a826f;font-size:12px;letter-spacing:.12em;text-transform:uppercase">${escape(group)}</p>
<p style="margin:8px 0 4px;font-size:40px;font-weight:500;letter-spacing:-0.03em;color:#a3482f">${escape(p.amount)}</p>
<p style="margin:0 0 28px;font-size:15px;color:#5f5a50">${escape(sender)} reminded you that you owe them this.</p>
<p style="margin:0"><a href="${settleUrl}" style="background:#1b1a17;color:#fffdf8;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:14px">Settle up</a></p>
<p style="margin:28px 0 0;font-size:12px;color:#8a826f">Don't want these? <a href="${settingsUrl}" style="color:#8a826f">Turn off reminder emails</a>.</p>
</div></div>`;
  const text = `${subject}.\n\nSettle up: ${settleUrl}\n\nDon't want these? Turn off reminder emails: ${settingsUrl}`;
  return { subject, html, text };
}

/** The weekly settle-up email: one row per group the person owes in, each with a link to settle there. */
export function weeklyEmail(p: { name: string; lines: WeeklyLine[]; appUrl: string }) {
  const settingsUrl = pageUrl(p.appUrl, "/settings");
  const rows = p.lines.map((l) => ({
    group: oneLine(`${l.group.emoji} ${l.group.name}`),
    to: l.to.map((t) => oneLine(t.name)).join(", "),
    amount: formatMoney(l.amountMinor, l.currency),
    url: pageUrl(p.appUrl, `/groups/${l.group.id}/balances`),
  }));
  const subject =
    rows.length === 1 ? `Settle up: you owe ${rows[0].amount} in ${rows[0].group}` : `Settle up: you owe in ${rows.length} groups`;
  const table = rows
    .map(
      (r) =>
        `<tr><td style="padding:12px 0;border-top:1px solid #e7e1d4">${escape(r.group)}<br><span style="font-size:13px;color:#8a826f">to ${escape(r.to)}</span></td><td style="padding:12px 0;border-top:1px solid #e7e1d4;text-align:right;white-space:nowrap"><b style="color:#a3482f">${escape(r.amount)}</b><br><a href="${r.url}" style="font-size:13px;color:#1b1a17">Settle</a></td></tr>`,
    )
    .join("");
  const html = `<div style="background:#f6f3ec;padding:32px"><div style="max-width:480px;margin:auto;background:#fffdf8;border:1px solid #e7e1d4;border-radius:16px;padding:32px;font-family:-apple-system,Segoe UI,sans-serif;color:#1b1a17">
<p style="margin:0;color:#8a826f;font-size:12px;letter-spacing:.12em;text-transform:uppercase">Settle up</p>
<p style="margin:8px 0 20px;font-size:15px;color:#5f5a50">Hi ${escape(oneLine(p.name))}, here's what you owe on Evenly.</p>
<table style="width:100%;font-size:14px;border-collapse:collapse">${table}</table>
<p style="margin:28px 0 0;font-size:12px;color:#8a826f">Don't want these? <a href="${settingsUrl}" style="color:#8a826f">Turn off reminder emails</a>.</p>
</div></div>`;
  const text = [
    `Hi ${oneLine(p.name)}, here's what you owe on Evenly:`,
    ...rows.map((r) => `${r.group}: ${r.amount} to ${r.to}\nSettle: ${r.url}`),
    `Don't want these? Turn off reminder emails: ${settingsUrl}`,
  ].join("\n\n");
  return { subject, html, text };
}
