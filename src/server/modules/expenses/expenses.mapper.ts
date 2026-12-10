import type { ExpenseDTO } from "@/shared/contracts";
import { toDateInput } from "@/shared/dates";
import { toPerson } from "@/server/modules/people/person.mapper";
import type { ExpenseWithRelations } from "./expenses.repository";

export function viewerEffect(amountMinor: number, paidById: string, viewerShare: number, viewerId: string) {
  return paidById === viewerId ? amountMinor - viewerShare : -viewerShare;
}

export function toExpenseDTO(e: ExpenseWithRelations & { recurringRule?: { active: boolean } | null }, viewerId: string): ExpenseDTO {
  const mine = e.shares.find((s) => s.userId === viewerId)?.amountMinor ?? 0;
  return {
    id: e.id,
    groupId: e.groupId,
    description: e.description,
    amountMinor: e.amountMinor,
    currency: e.currency,
    date: toDateInput(e.date),
    category: e.category,
    notes: e.notes,
    splitMode: e.splitMode,
    paidBy: toPerson(e.paidBy),
    shares: e.shares.map((s) => ({ person: toPerson(s.user), amountMinor: s.amountMinor, weight: s.weight })),
    viewerEffectMinor: viewerEffect(e.amountMinor, e.paidById, mine, viewerId),
    recurring: !!e.recurringRule?.active,
    createdBy: toPerson(e.createdBy),
    createdAt: e.createdAt.toISOString(),
    updatedAt: e.updatedAt.toISOString(),
  };
}
