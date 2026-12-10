import nodemailer, { type Transporter } from "nodemailer";

let transport: Transporter | null = null;

export function mailer() {
  if (!transport) {
    const url = process.env.SMTP_URL;
    if (!url) throw new Error("SMTP_URL environment variable is required");
    transport = nodemailer.createTransport(url);
  }
  return transport;
}

export async function sendMail(to: string, subject: string, html: string, text: string) {
  await mailer().sendMail({ from: process.env.MAIL_FROM ?? "Evenly <hello@evenly.local>", to, subject, html, text });
}
