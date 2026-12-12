import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { prisma } from "@/server/db";
import { HttpError } from "@/server/http";

export type Viewer = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  timezone: string;
  currency: string;
  digestEnabled: boolean;
  remindersEnabled: boolean;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image,
    timezone: user.timezone,
    currency: user.currency,
    digestEnabled: user.digestEnabled,
    remindersEnabled: user.remindersEnabled,
  };
});

/** For pages: sends signed-out visitors to sign in, then back here. */
export async function requireViewerPage(returnTo?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(returnTo ? `/sign-in?next=${encodeURIComponent(returnTo)}` : "/sign-in");
  return viewer;
}

/** For API routes. */
export async function requireViewer(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) throw new HttpError(401, "Sign in to continue");
  return viewer;
}
