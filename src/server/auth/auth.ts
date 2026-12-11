import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins";
import { prisma } from "@/server/db";
import { sendSignInLink } from "@/server/auth/sign-in-email";
import { nameFromEmail } from "@/shared/names";

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} environment variable is required`);
  return value;
}

const baseURL = requiredEnv("BETTER_AUTH_URL").replace(/\/$/, "");
const trustedOrigins = (process.env.BETTER_AUTH_ALLOWED_ORIGINS ?? baseURL)
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  baseURL,
  secret: requiredEnv("BETTER_AUTH_SECRET"),
  trustedOrigins,
  user: {
    additionalFields: {
      timezone: { type: "string", required: false, defaultValue: "Asia/Kolkata", input: false },
      currency: { type: "string", required: false, defaultValue: "INR", input: false },
      digestEnabled: { type: "boolean", required: false, defaultValue: true, input: false },
      remindersEnabled: { type: "boolean", required: false, defaultValue: true, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  databaseHooks: {
    user: {
      // Email sign-up has no name yet; people can change it in settings.
      create: { before: async (user) => ({ data: { ...user, name: user.name?.trim() || nameFromEmail(user.email) } }) },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 15 * 60,
      storeToken: "hashed",
      sendMagicLink: ({ email, url }) => sendSignInLink(email, url),
    }),
    nextCookies(),
  ],
});
