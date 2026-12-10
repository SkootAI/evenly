"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { GroupKind } from "@/shared/enums";
import { CURRENCIES, CURRENCY_CODES } from "@/shared/money";
import { ResponsiveSheet } from "./responsive-sheet";
import type { ViewerLite } from "./app-actions";

export type EditableGroup = { id: string; name: string; emoji: string; kind: GroupKind; currency: string; currencyLocked: boolean };

const KINDS: { kind: GroupKind; label: string; emoji: string }[] = [
  { kind: GroupKind.HOME, label: "Home", emoji: "🏠" },
  { kind: GroupKind.TRIP, label: "Trip", emoji: "✈️" },
  { kind: GroupKind.COUPLE, label: "Couple", emoji: "💛" },
  { kind: GroupKind.WORK, label: "Work", emoji: "🍱" },
  { kind: GroupKind.OTHER, label: "Other", emoji: "✨" },
];

const EMOJIS = [
  "🏠",
  "🏡",
  "🛋️",
  "✈️",
  "🏖️",
  "🏝️",
  "⛰️",
  "🏕️",
  "🚗",
  "🍱",
  "🍕",
  "☕️",
  "🍻",
  "🎉",
  "🎂",
  "🎬",
  "⚽️",
  "🏸",
  "🎸",
  "💛",
  "🌴",
  "🌸",
  "🐶",
  "💼",
];

export function GroupSheet({
  open,
  onOpenChange,
  group,
  viewer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  group?: EditableGroup;
  viewer: ViewerLite;
}) {
  const router = useRouter();
  const [name, setName] = useState(group?.name ?? "");
  const [emoji, setEmoji] = useState(group?.emoji ?? "🏠");
  const [kind, setKind] = useState<GroupKind>(group?.kind ?? GroupKind.HOME);
  const [currency, setCurrency] = useState(group?.currency ?? viewer.currency);
  const [emojiTouched, setEmojiTouched] = useState(!!group);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const body = { name: name.trim(), emoji, kind, currency };
      if (group) {
        await api(`/api/groups/${group.id}`, { method: "PATCH", body });
        toast.success("Saved");
        onOpenChange(false);
        router.refresh();
      } else {
        const created = await api<{ id: string }>("/api/groups", { body });
        onOpenChange(false);
        router.push(`/groups/${created.id}`);
        router.refresh();
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={group ? "Edit group" : "New group"}
      footer={
        <Button onClick={save} disabled={!name.trim() || saving} className="h-11 w-full rounded-full text-[15px]">
          {saving ? "Saving…" : group ? "Save" : "Create group"}
        </Button>
      }
    >
      <div className="space-y-6" onKeyDown={(e) => e.key === "Enter" && save()}>
        <div className="flex flex-col items-center gap-4">
          <span className="flex size-20 items-center justify-center rounded-[1.6rem] border border-border bg-gradient-to-br from-card to-secondary text-4xl shadow-soft">
            {emoji}
          </span>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Group name"
            maxLength={60}
            aria-label="Group name"
            className="display h-auto border-0 bg-transparent text-center text-3xl shadow-none focus-visible:ring-0 md:text-3xl"
          />
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              onClick={() => {
                setKind(k.kind);
                if (!emojiTouched) setEmoji(k.emoji);
              }}
              className={cn(
                "flex flex-col items-center gap-1 rounded-xl border py-2.5 text-xs transition-colors",
                kind === k.kind ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:bg-muted",
              )}
            >
              <span className="text-lg">{k.emoji}</span>
              {k.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-8 gap-1">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => {
                setEmoji(e);
                setEmojiTouched(true);
              }}
              className={cn(
                "flex aspect-square items-center justify-center rounded-lg text-xl hover:bg-muted",
                emoji === e && "bg-muted ring-1 ring-foreground/20",
              )}
            >
              {e}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted-foreground">Currency</span>
          <Select value={currency} onValueChange={setCurrency} disabled={group?.currencyLocked}>
            <SelectTrigger className="w-48 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCY_CODES.map((c) => (
                <SelectItem key={c} value={c}>
                  {CURRENCIES[c].symbol} {CURRENCIES[c].name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </ResponsiveSheet>
  );
}
