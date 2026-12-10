import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { createSession, SESSION_COOKIE } from "../../scripts/session";

export const USERS = {
  asha: { email: "asha.e2e@example.test", name: "Asha Rao" },
  ben: { email: "ben.e2e@example.test", name: "Ben Thomas" },
} as const;

export const stateFile = (who: keyof typeof USERS) => `tests/e2e/.auth/${who}.json`;

/** Fresh test users with a session each; their old groups are removed first. */
export default async function globalSetup() {
  const prisma = new PrismaClient();
  try {
    const emails = Object.values(USERS).map((u) => u.email);
    const old = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = old.map((u) => u.id);
    await prisma.group.deleteMany({ where: { memberships: { some: { userId: { in: ids } } } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });

    mkdirSync("tests/e2e/.auth", { recursive: true });
    for (const [key, u] of Object.entries(USERS)) {
      await prisma.user.create({ data: { id: randomUUID(), email: u.email, name: u.name, emailVerified: true } });
      const { cookieValue } = await createSession(prisma, u.email);
      writeFileSync(
        stateFile(key as keyof typeof USERS),
        JSON.stringify({
          cookies: [
            {
              name: SESSION_COOKIE,
              value: cookieValue,
              domain: "localhost",
              path: "/",
              expires: -1,
              httpOnly: true,
              secure: false,
              sameSite: "Lax",
            },
          ],
          origins: [],
        }),
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}
