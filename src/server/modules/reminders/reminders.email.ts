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

/** "Asha reminded you: you owe ₹600 in Flat 3B", with a link to settle up and one to turn these off. */
export function nudgeEmail(p: { senderName: string; amount: string; groupName: string; groupId: string; appUrl: string }) {
  const sender = oneLine(p.senderName);
  const group = oneLine(p.groupName);
  const settleUrl = `${p.appUrl}/groups/${p.groupId}/balances`;
  const settingsUrl = `${p.appUrl}/settings`;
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
