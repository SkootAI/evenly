"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import type { GroupKind } from "@/shared/enums";
import { ExpenseSheet } from "./expense-sheet";
import { ExpenseDetailSheet } from "./expense-detail-sheet";
import { SettleSheet, type SettleOptions } from "./settle-sheet";
import { GroupSheet, type EditableGroup } from "./group-sheet";
import { CommandMenu } from "./command-menu";
import type { ExpenseDTO, PersonDTO } from "@/shared/contracts";

export type GroupLite = { id: string; name: string; emoji: string; currency: string; kind: GroupKind };
export type ViewerLite = { id: string; name: string; image: string | null; timezone: string; currency: string };

type Actions = {
  viewer: ViewerLite;
  groups: GroupLite[];
  openExpense: (opts?: { groupId?: string; expenseId?: string; copyFrom?: ExpenseDTO }) => void;
  openExpenseDetail: (expenseId: string) => void;
  openSettle: (opts: SettleOptions) => void;
  openGroup: (group?: EditableGroup) => void;
  openSearch: () => void;
};

const ActionsContext = createContext<Actions | null>(null);

export function useAppActions() {
  const ctx = useContext(ActionsContext);
  if (!ctx) throw new Error("useAppActions outside AppActionsProvider");
  return ctx;
}

function typingInField(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function AppActionsProvider({
  viewer,
  groups,
  people,
  children,
}: {
  viewer: ViewerLite;
  groups: GroupLite[];
  people: PersonDTO[];
  children: React.ReactNode;
}) {
  // Each open gets a fresh key, so a sheet starts clean without resetting state in effects.
  const [expense, setExpense] = useState<{ open: boolean; key: number; groupId?: string; expenseId?: string; copyFrom?: ExpenseDTO }>({
    open: false,
    key: 0,
  });
  const [detail, setDetail] = useState<{ open: boolean; expenseId?: string }>({ open: false });
  const [settle, setSettle] = useState<{ open: boolean; key: number; options: SettleOptions | null }>({
    open: false,
    key: 0,
    options: null,
  });
  const [group, setGroup] = useState<{ open: boolean; key: number; group?: EditableGroup }>({ open: false, key: 0 });
  const [search, setSearch] = useState(false);

  const openExpense = useCallback((opts?: { groupId?: string; expenseId?: string; copyFrom?: ExpenseDTO }) => {
    setDetail((d) => ({ ...d, open: false }));
    setExpense((s) => ({ open: true, key: s.key + 1, ...opts }));
  }, []);
  // Stable, because the sheet loads the expense again, over any edits, when this changes.
  const setExpenseOpen = useCallback((open: boolean) => setExpense((s) => ({ ...s, open })), []);
  const openExpenseDetail = useCallback((expenseId: string) => setDetail({ open: true, expenseId }), []);
  const openSettle = useCallback((options: SettleOptions) => setSettle((s) => ({ open: true, key: s.key + 1, options })), []);
  const openGroup = useCallback((g?: EditableGroup) => setGroup((s) => ({ open: true, key: s.key + 1, group: g })), []);
  const openSearch = useCallback(() => setSearch(true), []);

  // The group the page is about, if any, is the default for new expenses.
  const currentGroupId = useCurrentGroupId();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((s) => !s);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typingInField(e.target)) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "n" && groups.length) {
        e.preventDefault();
        openExpense({ groupId: currentGroupId });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [groups.length, openExpense, currentGroupId]);

  const value = useMemo(
    () => ({ viewer, groups, openExpense, openExpenseDetail, openSettle, openGroup, openSearch }),
    [viewer, groups, openExpense, openExpenseDetail, openSettle, openGroup, openSearch],
  );

  return (
    <ActionsContext.Provider value={value}>
      {children}
      <ExpenseSheet
        key={`expense-${expense.key}`}
        open={expense.open}
        onOpenChange={setExpenseOpen}
        groupId={expense.groupId}
        expenseId={expense.expenseId}
        copyFrom={expense.copyFrom}
        groups={groups}
        viewer={viewer}
      />
      <ExpenseDetailSheet
        open={detail.open}
        onOpenChange={(open) => setDetail((s) => ({ ...s, open }))}
        expenseId={detail.expenseId}
        viewer={viewer}
        onEdit={(expenseId) => openExpense({ expenseId })}
        onAddAgain={(copyFrom) => openExpense({ copyFrom, groupId: copyFrom.groupId })}
      />
      <SettleSheet
        key={`settle-${settle.key}`}
        open={settle.open}
        onOpenChange={(open) => setSettle((s) => ({ ...s, open }))}
        options={settle.options}
        groups={groups}
        viewer={viewer}
      />
      <GroupSheet
        key={`group-${group.key}`}
        open={group.open}
        onOpenChange={(open) => setGroup((s) => ({ ...s, open }))}
        group={group.group}
        viewer={viewer}
      />
      <CommandMenu open={search} onOpenChange={setSearch} groups={groups} people={people} />
    </ActionsContext.Provider>
  );
}

function useCurrentGroupId() {
  const path = usePathname();
  const match = path.match(/^\/groups\/([^/]+)/);
  return match?.[1];
}
