import { redirect } from "next/navigation";
import { getViewer } from "@/server/auth/session";
import { groupsService } from "@/server/modules/groups/groups.service";
import { prisma } from "@/server/db";
import { HttpError } from "@/server/http";
import { LogoMark } from "@/components/brand/logo";
import { AvatarStack } from "@/components/app/avatar";
import { GroupTile } from "@/components/app/group-tile";
import { EmailSignIn } from "@/components/app/email-sign-in";
import { JoinButton } from "@/components/app/join-button";

export const metadata = { title: "Join" };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const preview = await groupsService.preview(code).catch((e) => (e instanceof HttpError ? null : Promise.reject(e)));
  const viewer = await getViewer();

  if (preview && viewer) {
    const member = await prisma.membership.findFirst({ where: { groupId: preview.id, userId: viewer.id, leftAt: null } });
    if (member) redirect(`/groups/${preview.id}`);
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6">
      <div className="rise flex w-full max-w-sm flex-col items-center gap-8 text-center">
        <LogoMark className="size-10" />
        {preview ? (
          <>
            <div className="flex flex-col items-center gap-5">
              <GroupTile emoji={preview.emoji} size="lg" className="size-24 rounded-[1.8rem] text-5xl" />
              <div className="space-y-3">
                <h1 className="display text-5xl">{preview.name}</h1>
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <AvatarStack people={preview.members} total={preview.memberCount} size="sm" max={5} />
                  {preview.memberCount} {preview.memberCount === 1 ? "person" : "people"}
                </div>
              </div>
            </div>
            {viewer ? <JoinButton code={code} /> : <EmailSignIn callbackURL={`/join/${code}`} inboxUrl={process.env.MAIL_INBOX_URL} />}
          </>
        ) : (
          <div className="space-y-3">
            <h1 className="display text-4xl">Link expired</h1>
            <p className="text-sm text-muted-foreground">Ask for a new invite link.</p>
          </div>
        )}
      </div>
    </main>
  );
}
