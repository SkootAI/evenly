"use client";

import { useState } from "react";
import { Bell, Check, Link2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { PersonDTO } from "@/shared/contracts";
import { firstName } from "@/shared/names";
import { useAppActions } from "./app-actions";

export function NewGroupButton() {
  const { openGroup } = useAppActions();
  return (
    <Button variant="outline" onClick={() => openGroup()} className="h-10 rounded-full px-4">
      <Plus /> New group
    </Button>
  );
}

export function AddExpenseButton({ groupId, className }: { groupId: string; className?: string }) {
  const { openExpense } = useAppActions();
  return (
    <Button onClick={() => openExpense({ groupId })} className={className ?? "h-10 rounded-full px-4"}>
      <Plus /> Expense
    </Button>
  );
}

export function SettleButton({
  groupId,
  from,
  to,
  amountMinor,
  variant = "outline",
  className,
  children,
}: {
  groupId: string;
  from?: PersonDTO;
  to?: PersonDTO;
  amountMinor?: number;
  variant?: "outline" | "default" | "ghost";
  className?: string;
  children?: React.ReactNode;
}) {
  const { openSettle } = useAppActions();
  return (
    <Button
      variant={variant}
      onClick={() => openSettle({ groupId, fromId: from?.id, toId: to?.id, amountMinor })}
      className={className ?? "h-10 rounded-full px-4"}
    >
      {children ?? "Settle up"}
    </Button>
  );
}

/**
 * Emails someone who owes the viewer in this group. The server allows one per person, per group, per day.
 * `compact` shows only the bell on phones, where the row is tight; the label stays for screen readers.
 */
export function RemindButton({
  groupId,
  person,
  compact,
  className,
}: {
  groupId: string;
  person: PersonDTO;
  compact?: boolean;
  className?: string;
}) {
  const [sending, setSending] = useState(false);
  async function remind() {
    setSending(true);
    try {
      await api(`/api/groups/${groupId}/reminders`, { body: { toUserId: person.id } });
      toast.success(`Reminder sent to ${firstName(person.name)}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSending(false);
    }
  }
  return (
    <Button variant="outline" onClick={remind} disabled={sending} className={className ?? "h-10 rounded-full px-4"}>
      <Bell /> <span className={compact ? "max-sm:sr-only" : undefined}>Remind</span>
    </Button>
  );
}

export function CopyInviteButton({ code, className, label = "Invite" }: { code: string; className?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const url = `${window.location.origin}/join/${code}`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: "Join on Evenly", url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Invite link copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }
  return (
    <Button variant="outline" onClick={copy} className={className ?? "h-10 rounded-full px-4"}>
      {copied ? <Check /> : <Link2 />} {label}
    </Button>
  );
}
