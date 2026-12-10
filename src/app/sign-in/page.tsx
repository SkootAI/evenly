import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/session";
import { LogoMark } from "@/components/brand/logo";
import { EmailSignIn } from "@/components/app/email-sign-in";

export const metadata = { title: "Sign in" };

function safeNext(next?: string) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const target = safeNext(next);
  if (await getViewer()) redirect(target);
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60 [background:radial-gradient(60rem_40rem_at_50%_-10%,var(--brass-soft),transparent_60%)]"
      />
      <div className="rise relative flex w-full max-w-sm flex-col items-center gap-10 text-center">
        <LogoMark className="size-14" />
        <div className="space-y-4">
          <h1 className="font-logo text-6xl italic">evenly</h1>
          <p className="text-muted-foreground">Shared money, settled.</p>
        </div>
        <EmailSignIn callbackURL={target} inboxUrl={process.env.MAIL_INBOX_URL} linkFailed={Boolean(error)} />
      </div>
      <SquareMotif />
    </main>
  );
}

/** Two quiet bars at the foot of the page, echoing the mark. */
function SquareMotif() {
  return (
    <div aria-hidden className="absolute bottom-10 flex flex-col items-center gap-1.5 opacity-50">
      <span className="h-px w-10 bg-foreground/40" />
      <span className="h-px w-10 bg-brass" />
    </div>
  );
}
