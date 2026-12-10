"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { PersonDTO } from "@/shared/contracts";
import { currencySymbol, formatMoney, parseAmount, toInputString } from "@/shared/money";
import { todayIn } from "@/shared/dates";
import { Avatar, firstName } from "./avatar";
import { ResponsiveSheet } from "./responsive-sheet";
import type { GroupLite, ViewerLite } from "./app-actions";

export type SettleOptions = { groupId: string; fromId?: string; toId?: string; amountMinor?: number };

function PersonPick({
  people,
  value,
  onChange,
  viewerId,
  label,
}: {
  people: PersonDTO[];
  value?: string;
  onChange: (id: string) => void;
  viewerId: string;
  label: string;
}) {
  const p = people.find((x) => x.id === value);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={label} className="flex w-24 flex-col items-center gap-2 rounded-2xl p-2 hover:bg-muted">
          {p ? <Avatar person={p} size="lg" /> : <span className="size-12 rounded-full bg-muted" />}
          <span className="w-full truncate text-center text-sm">{p ? (p.id === viewerId ? "You" : firstName(p.name)) : "Pick"}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-h-72 w-60 overflow-y-auto rounded-2xl p-1.5">
        {people.map((x) => (
          <button
            key={x.id}
            type="button"
            onClick={() => onChange(x.id)}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm hover:bg-muted"
          >
            <Avatar person={x} size="sm" />
            <span className="flex-1 truncate text-left">{x.id === viewerId ? "You" : x.name}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
}

export function SettleSheet({
  open,
  onOpenChange,
  options,
  groups,
  viewer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: SettleOptions | null;
  groups: GroupLite[];
  viewer: ViewerLite;
}) {
  const router = useRouter();
  const group = groups.find((g) => g.id === options?.groupId);
  const currency = group?.currency ?? viewer.currency;
  const [people, setPeople] = useState<PersonDTO[]>([]);
  const [fromId, setFromId] = useState<string | undefined>(options?.fromId ?? viewer.id);
  const [toId, setToId] = useState<string | undefined>(options?.toId);
  const [amount, setAmount] = useState(options?.amountMinor ? toInputString(options.amountMinor, currency) : "");
  const [date, setDate] = useState(() => todayIn(viewer.timezone));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open || !options) return;
    api<PersonDTO[]>(`/api/groups/${options.groupId}/members`)
      .then((list) => {
        // People with a balance who have left can still be paid.
        const extra = [options.fromId, options.toId].filter((id): id is string => !!id && !list.some((p) => p.id === id));
        setPeople([...list, ...extra.map((id) => ({ id, name: "Former member", image: null }))]);
      })
      .catch((e) => toast.error(e.message));
  }, [open, options]);

  const minor = parseAmount(amount, currency) ?? 0;
  const canSave = !!fromId && !!toId && fromId !== toId && minor > 0 && !saving;

  async function save() {
    if (!canSave || !options) return;
    setSaving(true);
    try {
      await api(`/api/groups/${options.groupId}/settlements`, { body: { fromUserId: fromId, toUserId: toId, amountMinor: minor, date } });
      router.refresh();
      if (options.amountMinor && minor === options.amountMinor) {
        setDone(true);
        setTimeout(() => onOpenChange(false), 1400);
      } else {
        toast.success("Payment recorded");
        onOpenChange(false);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const nameOf = (id?: string) => {
    const p = people.find((x) => x.id === id);
    return !p ? "" : p.id === viewer.id ? "You" : firstName(p.name);
  };
  const pair =
    fromId === viewer.id || toId === viewer.id
      ? `You and ${nameOf(fromId === viewer.id ? toId : fromId)}`
      : `${nameOf(fromId)} and ${nameOf(toId)}`;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Settle up"
      footer={
        done ? null : (
          <Button onClick={save} disabled={!canSave} className="h-11 w-full rounded-full text-[15px]">
            {saving ? "Recording…" : "Record payment"}
          </Button>
        )
      }
    >
      {done ? (
        <div className="flex flex-col items-center gap-4 py-10 text-center">
          <span className="pop flex size-20 items-center justify-center rounded-full bg-owed-soft">
            <svg viewBox="0 0 32 32" className="size-9">
              <rect x="7" y="11" width="18" height="3" rx="1.5" className="fill-owed" />
              <rect x="7" y="18" width="18" height="3" rx="1.5" className="fill-owed" />
            </svg>
          </span>
          <p className="display text-4xl">All square</p>
          <p className="text-sm text-muted-foreground">{pair}</p>
        </div>
      ) : (
        <div className="space-y-7" onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && save()}>
          <div className="flex items-center justify-center gap-2">
            <PersonPick people={people} value={fromId} onChange={setFromId} viewerId={viewer.id} label="Who paid" />
            <button
              type="button"
              aria-label="Swap"
              onClick={() => {
                setFromId(toId);
                setToId(fromId);
              }}
              className="group flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <ArrowRight className="size-5 group-hover:hidden" />
              <ArrowLeftRight className="hidden size-4 group-hover:block" />
            </button>
            <PersonPick people={people} value={toId} onChange={setToId} viewerId={viewer.id} label="Who got paid" />
          </div>
          <label className="flex items-baseline justify-center gap-1">
            <span className="display text-3xl text-muted-foreground">{currencySymbol(currency)}</span>
            <input
              autoFocus
              inputMode="decimal"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
              aria-label="Amount"
              className="display tabular bg-transparent text-center text-6xl outline-none placeholder:text-muted-foreground/40"
              style={{ width: `${Math.max(1, amount.length || 1) + 0.5}ch` }}
            />
          </label>
          {options?.amountMinor && minor !== options.amountMinor ? (
            <p className="-mt-4 text-center text-xs text-muted-foreground">
              Full amount{" "}
              <button
                type="button"
                className="underline underline-offset-2"
                onClick={() => setAmount(toInputString(options.amountMinor!, currency))}
              >
                {formatMoney(options.amountMinor, currency)}
              </button>
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-muted-foreground">
              {group ? <span className="text-base">{group.emoji}</span> : null}
              {group?.name}
            </span>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Date"
              className="h-9 rounded-lg bg-muted px-3 text-sm outline-none"
            />
          </div>
        </div>
      )}
    </ResponsiveSheet>
  );
}
