"use client";

import { useState } from "react";
import { MailIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

type Props = {
  /** Where to land after the link is opened. */
  callbackURL: string;
  /** A local inbox to open after sending (Mailpit), when configured. */
  inboxUrl?: string;
  /** Set when an earlier link failed, e.g. it expired. */
  linkFailed?: boolean;
};

export function EmailSignIn({ callbackURL, inboxUrl, linkFailed }: Props) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState(linkFailed ? "That link has expired. Send a new one." : "");

  if (sentTo) {
    return (
      <div className="pop flex w-full flex-col items-center gap-5">
        <span className="grid size-14 place-items-center rounded-full bg-brass-soft text-brass">
          <MailIcon className="size-6" />
        </span>
        <div className="space-y-1.5">
          <p className="text-lg font-medium">Check your inbox</p>
          <p className="text-sm text-muted-foreground">
            We sent a sign-in link to <span className="text-foreground">{sentTo}</span>
          </p>
        </div>
        <div className="flex w-full flex-col gap-2">
          {inboxUrl && (
            <Button asChild className="h-12 w-full rounded-full text-[15px]">
              <a href={inboxUrl} target="_blank" rel="noreferrer">
                Open inbox
              </a>
            </Button>
          )}
          <Button variant="ghost" className="h-11 rounded-full text-muted-foreground" onClick={() => setSentTo(null)}>
            Use another email
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="flex w-full flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const address = email.trim().toLowerCase();
        setBusy(true);
        setError("");
        const { error } = await authClient.signIn.magicLink({
          email: address,
          callbackURL,
          errorCallbackURL: `/sign-in?next=${encodeURIComponent(callbackURL)}`,
        });
        setBusy(false);
        if (error) setError(error.message ?? "Couldn't send the link. Try again.");
        else setSentTo(address);
      }}
    >
      <Input
        type="email"
        name="email"
        required
        autoComplete="email"
        aria-label="Email"
        placeholder="you@example.com"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="h-12 rounded-full bg-card px-5 text-center text-[15px] md:text-[15px]"
      />
      <Button type="submit" disabled={busy} className="h-12 w-full rounded-full text-[15px]">
        {busy ? "Sending…" : "Continue with email"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-owe">
          {error}
        </p>
      )}
    </form>
  );
}
