"use client";

import { useEffect, useState } from "react";
import { CopyPlus, Pencil, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { ExpenseDTO } from "@/shared/contracts";
import { CATEGORY_META } from "@/shared/categories";
import { formatMoney } from "@/shared/money";
import { formatDay, formatTime } from "@/shared/dates";
import { cn } from "@/lib/utils";
import { Avatar, firstName } from "./avatar";
import { BigMoney } from "./money";
import { CategoryIcon } from "./category-icon";
import { ResponsiveSheet } from "./responsive-sheet";
import type { ViewerLite } from "./app-actions";

export function ExpenseDetailSheet({
  open,
  onOpenChange,
  expenseId,
  viewer,
  onEdit,
  onAddAgain,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expenseId?: string;
  viewer: ViewerLite;
  onEdit: (expenseId: string) => void;
  /** A new expense copied from this one, dated today. */
  onAddAgain: (expenseId: string, groupId: string) => void;
}) {
  const [loadedExpense, setExpense] = useState<ExpenseDTO | null>(null);
  const expense = loadedExpense?.id === expenseId ? loadedExpense : null;

  useEffect(() => {
    if (!open || !expenseId) return;
    let cancelled = false;
    api<ExpenseDTO>(`/api/expenses/${expenseId}`)
      .then((e) => !cancelled && setExpense(e))
      .catch((e) => {
        toast.error(e.message);
        onOpenChange(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, expenseId, onOpenChange]);

  const e = expense;
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Expense"
      footer={
        e ? (
          <div className="flex gap-3">
            <Button variant="outline" className="h-11 flex-1 rounded-full text-[15px]" onClick={() => onEdit(e.id)}>
              <Pencil /> Edit
            </Button>
            <Button variant="outline" className="h-11 flex-1 rounded-full text-[15px]" onClick={() => onAddAgain(e.id, e.groupId)}>
              <CopyPlus /> Add again
            </Button>
          </div>
        ) : null
      }
    >
      {!e ? (
        <div className="space-y-4 py-6">
          <div className="mx-auto size-14 animate-pulse rounded-full bg-muted" />
          <div className="mx-auto h-10 w-40 animate-pulse rounded bg-muted" />
          <div className="mx-auto h-4 w-56 animate-pulse rounded bg-muted" />
        </div>
      ) : (
        <div className="space-y-7">
          <div className="flex flex-col items-center gap-3 pt-2 text-center">
            <CategoryIcon category={e.category} className="size-14 [&_svg]:size-6" />
            <div>
              <p className="text-[15px]">{e.description}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {CATEGORY_META[e.category].label} · {formatDay(new Date(`${e.date}T00:00:00Z`), "EEE d MMM yyyy")}
                {e.recurring ? (
                  <span className="ml-1.5 inline-flex items-center gap-1 text-brass">
                    · <Repeat className="size-3" /> monthly
                  </span>
                ) : null}
              </p>
            </div>
            <p className="display text-6xl">
              <BigMoney minor={e.amountMinor} currency={e.currency} />
            </p>
            {e.viewerEffectMinor !== 0 ? (
              <p
                className={cn(
                  "rounded-full px-3 py-1 text-xs",
                  e.viewerEffectMinor > 0 ? "bg-owed-soft text-owed" : "bg-owe-soft text-owe",
                )}
              >
                {e.viewerEffectMinor > 0 ? "You lent " : "You borrowed "}
                <span className="tabular">{formatMoney(e.viewerEffectMinor, e.currency)}</span>
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                {e.paidBy.id === viewer.id || e.shares.some((s) => s.person.id === viewer.id) ? "All yours" : "You're not in this one"}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center gap-3 border-b border-border pb-3">
              <Avatar person={e.paidBy} />
              <p className="flex-1 text-sm">
                {e.paidBy.id === viewer.id ? "You" : e.paidBy.name} <span className="text-muted-foreground">paid</span>
              </p>
              <p className="tabular text-sm">{formatMoney(e.amountMinor, e.currency)}</p>
            </div>
            <ul className="relative mt-1 ml-[18px] border-l border-dashed border-border">
              {e.shares.map((s) => (
                <li key={s.person.id} className="relative flex items-center gap-3 py-2 pl-5">
                  <Avatar person={s.person} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {s.person.id === viewer.id ? "You" : s.person.name}
                    {s.weight !== null ? (
                      <span className="tabular ml-2 text-xs text-muted-foreground">
                        {e.splitMode === "PERCENT" ? `${s.weight / 100}%` : `${s.weight} ${s.weight === 1 ? "share" : "shares"}`}
                      </span>
                    ) : null}
                  </span>
                  <span className="tabular text-sm text-muted-foreground">{formatMoney(s.amountMinor, e.currency)}</span>
                </li>
              ))}
            </ul>
          </div>

          {e.notes ? <p className="rounded-xl bg-muted px-4 py-3 text-sm whitespace-pre-wrap">{e.notes}</p> : null}

          <p className="text-center text-[11px] text-muted-foreground">
            Added by {e.createdBy.id === viewer.id ? "you" : firstName(e.createdBy.name)} ·{" "}
            {formatTime(new Date(e.createdAt), viewer.timezone)}
            {e.updatedAt !== e.createdAt ? ` · edited ${formatTime(new Date(e.updatedAt), viewer.timezone)}` : ""}
          </p>
        </div>
      )}
    </ResponsiveSheet>
  );
}
