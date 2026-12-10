"use client";

import { useAppActions } from "./app-actions";

export function ExpenseLink({ expenseId, className, children }: { expenseId: string; className?: string; children: React.ReactNode }) {
  const { openExpenseDetail } = useAppActions();
  return (
    <button type="button" onClick={() => openExpenseDetail(expenseId)} className={className}>
      {children}
    </button>
  );
}
