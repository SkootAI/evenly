import { sendMail } from "@/server/mail";

export async function sendSignInLink(email: string, url: string) {
  const html = `<div style="background:#f6f3ec;padding:32px"><div style="max-width:420px;margin:auto;background:#fffdf8;border:1px solid #e7e1d4;border-radius:16px;padding:32px;font-family:-apple-system,Segoe UI,sans-serif;color:#1b1a17;text-align:center">
<div style="font-family:Georgia,serif;font-style:italic;font-size:32px">evenly</div>
<p style="margin:24px 0;font-size:15px;color:#5f5a50">Tap to sign in. The link works once, for 15 minutes.</p>
<a href="${url}" style="display:inline-block;background:#1b1a17;color:#f6f3ec;text-decoration:none;padding:14px 28px;border-radius:999px;font-size:15px">Sign in to Evenly</a>
<p style="margin:24px 0 0;font-size:12px;color:#8a8478">Didn't ask for this? Ignore it.</p>
</div></div>`;
  const text = `Sign in to Evenly: ${url}\n\nThe link works once, for 15 minutes. Didn't ask for this? Ignore it.`;
  await sendMail(email, "Sign in to Evenly", html, text);
}
