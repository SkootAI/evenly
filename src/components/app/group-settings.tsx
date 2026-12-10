"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Repeat, RotateCw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { GroupDetailDTO, PersonDTO } from "@/shared/contracts";
import type { Category } from "@/shared/categories";
import { formatMoney } from "@/shared/money";
import { formatDay } from "@/shared/dates";
import { Avatar, firstName } from "./avatar";
import { CategoryIcon } from "./category-icon";
import { GroupTile } from "./group-tile";
import { CopyInviteButton } from "./group-buttons";
import { Card, Section } from "./section";
import { useAppActions } from "./app-actions";
import { cn } from "@/lib/utils";

type Rule = { id: string; description: string; amountMinor: number; category: Category; paidBy: PersonDTO; nextRunOn: string };

export function GroupSettings({ group, recurring, currencyLocked }: { group: GroupDetailDTO; recurring: Rule[]; currencyLocked: boolean }) {
  const router = useRouter();
  const { viewer, openGroup } = useAppActions();
  const [code, setCode] = useState(group.inviteCode);
  const owner = group.viewerRole === "OWNER";
  const myNet = group.viewerNetMinor;

  async function removeMember(m: PersonDTO, self: boolean) {
    try {
      await api(`/api/groups/${group.id}/members/${m.id}`, { method: "DELETE" });
      if (self) {
        toast.success(`You left ${group.name}`);
        router.push("/groups");
      } else {
        toast.success(`${firstName(m.name)} removed`);
      }
      router.refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-12 [&>*]:min-w-0">
      <div className="space-y-10">
        <Section title="Group">
          <Card className="flex items-center gap-4 p-4">
            <GroupTile emoji={group.emoji} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{group.name}</p>
              <p className="text-xs text-muted-foreground">{group.currency}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Edit group"
              onClick={() =>
                openGroup({
                  id: group.id,
                  name: group.name,
                  emoji: group.emoji,
                  kind: group.kind,
                  currency: group.currency,
                  currencyLocked,
                })
              }
            >
              <Pencil />
            </Button>
          </Card>
        </Section>

        <Section title="Invite">
          <Card className="space-y-4 p-4">
            <p className="truncate rounded-xl bg-muted px-3 py-2.5 font-mono text-xs text-muted-foreground">
              {typeof window === "undefined" ? "" : window.location.origin}/join/{code}
            </p>
            <div className="flex gap-2">
              <CopyInviteButton code={code} label="Copy link" className="h-9 flex-1 rounded-full" />
              {owner ? (
                <Button
                  variant="ghost"
                  className="h-9 rounded-full"
                  onClick={async () => {
                    const res = await api<{ inviteCode: string }>(`/api/groups/${group.id}/invite`, { method: "POST" }).catch((e) => {
                      toast.error(e.message);
                      return null;
                    });
                    if (res) {
                      setCode(res.inviteCode);
                      toast.success("New link. The old one no longer works.");
                    }
                  }}
                >
                  <RotateCw /> New link
                </Button>
              ) : null}
            </div>
          </Card>
        </Section>

        {recurring.length ? (
          <Section title="Every month">
            <Card className="divide-y divide-border px-4">
              {recurring.map((r) => (
                <div key={r.id} className="flex items-center gap-3 py-3">
                  <CategoryIcon category={r.category} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{r.description}</p>
                    <p className="text-xs text-muted-foreground">
                      <Repeat className="mr-1 inline size-3 text-brass" />
                      Next {formatDay(new Date(`${r.nextRunOn}T00:00:00Z`), "d MMM")} ·{" "}
                      {r.paidBy.id === viewer.id ? "you pay" : `${firstName(r.paidBy.name)} pays`}
                    </p>
                  </div>
                  <span className="tabular text-sm">{formatMoney(r.amountMinor, group.currency)}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Stop ${r.description}`}
                    onClick={async () => {
                      await api(`/api/recurring/${r.id}`, { method: "DELETE" }).catch((e) => toast.error(e.message));
                      toast.success("Stopped");
                      router.refresh();
                    }}
                  >
                    <X />
                  </Button>
                </div>
              ))}
            </Card>
          </Section>
        ) : null}
      </div>

      <div className="space-y-10">
        <Section title={`${group.memberCount} members`}>
          <Card className="divide-y divide-border px-4">
            {group.memberList.slice(0, 100).map((m) => {
              const self = m.id === viewer.id;
              return (
                <div key={m.id} className="flex items-center gap-3 py-3">
                  <Avatar person={m} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{self ? `${m.name} (you)` : m.name}</p>
                    {m.role === "OWNER" ? <p className="text-[11px] text-brass">Owner</p> : null}
                  </div>
                  <span
                    className={cn("tabular text-xs", m.netMinor > 0 ? "text-owed" : m.netMinor < 0 ? "text-owe" : "text-muted-foreground")}
                  >
                    {m.netMinor === 0 ? "square" : formatMoney(m.netMinor, group.currency)}
                  </span>
                  {owner && !self ? (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${m.name}`}
                      disabled={m.netMinor !== 0}
                      title={m.netMinor !== 0 ? "Settle up first" : undefined}
                      onClick={() => removeMember(m, false)}
                    >
                      <X />
                    </Button>
                  ) : null}
                </div>
              );
            })}
            {group.memberList.length > 100 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">+{group.memberList.length - 100} more</p>
            ) : null}
          </Card>
        </Section>

        <div className="flex items-center justify-between gap-4 rounded-3xl border border-dashed border-border p-4">
          <p className="text-sm text-muted-foreground">{myNet === 0 ? "Leave this group" : "Settle up to leave"}</p>
          <Button
            variant="destructive"
            className="rounded-full"
            disabled={myNet !== 0}
            onClick={() => removeMember({ id: viewer.id, name: viewer.name, image: viewer.image }, true)}
          >
            Leave
          </Button>
        </div>
      </div>
    </div>
  );
}
