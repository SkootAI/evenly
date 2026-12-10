/**
 * Signs a user in without the email link, for scripts, tests and browser automation on your machine.
 * Prints the session cookie: npm run auth:session -- someone@example.com
 * Refuses to run against production.
 */
import "dotenv/config";
import { createHmac, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

export const SESSION_COOKIE = "better-auth.session_token";

export function signSessionToken(token: string, secret: string) {
  const signature = createHmac("sha256", secret).update(token).digest("base64");
  return encodeURIComponent(`${token}.${signature}`);
}

export async function createSession(prisma: PrismaClient, email: string) {
  if (process.env.NODE_ENV === "production") throw new Error("Not available in production");
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new Error(`No user with email ${email}`);
  const token = randomBytes(24).toString("base64url");
  await prisma.session.create({
    data: {
      id: randomBytes(16).toString("hex"),
      token,
      userId: user.id,
      expiresAt: new Date(Date.now() + 7 * 864e5),
      userAgent: "evenly-dev-session",
    },
  });
  return { user, cookieValue: signSessionToken(token, secret) };
}

async function main() {
  const email = process.argv[2];
  if (!email) throw new Error("Usage: npm run auth:session -- <email>");
  const prisma = new PrismaClient();
  try {
    const { cookieValue } = await createSession(prisma, email);
    console.log(`${SESSION_COOKIE}=${cookieValue}`);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith("session.ts")) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
