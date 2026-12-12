import { z } from "zod";
import { Category, GroupKind, SplitMode } from "./enums";
import { CURRENCY_CODES } from "./money";

const id = z.string().min(1).max(64);
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const minor = z.number().int().positive("Enter an amount").max(2_000_000_000, "That amount is too large");
const currency = z.enum(CURRENCY_CODES as [string, ...string[]]);

export const groupInput = z.object({
  name: z.string().trim().min(1, "Name the group").max(60),
  emoji: z.string().trim().min(1).max(16),
  kind: z.enum(GroupKind),
  currency,
});
export type GroupInput = z.infer<typeof groupInput>;

export const groupUpdateInput = groupInput.partial();

export const splitPersonInput = z.object({ userId: id, value: z.number().int().nonnegative().nullable().optional() });

export const expenseInput = z.object({
  description: z.string().trim().min(1, "Add a description").max(120),
  amountMinor: minor,
  date: dateString,
  category: z.enum(Category),
  notes: z.string().trim().max(500).nullable().optional(),
  paidById: id,
  splitMode: z.enum(SplitMode),
  people: z.array(splitPersonInput).min(1, "Pick at least one person").max(500),
  repeatMonthly: z.boolean().optional(),
});
export type ExpenseInput = z.infer<typeof expenseInput>;

export const settlementInput = z.object({
  fromUserId: id,
  toUserId: id,
  amountMinor: minor,
  date: dateString,
});
export type SettlementInput = z.infer<typeof settlementInput>;

export const profileInput = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().min(1).max(64).optional(),
  currency: currency.optional(),
  digestEnabled: z.boolean().optional(),
  remindersEnabled: z.boolean().optional(),
});
export type ProfileInput = z.infer<typeof profileInput>;

export const reminderInput = z.object({ toUserId: id });
export type ReminderInput = z.infer<typeof reminderInput>;

/** One receipt, bill or ride screenshot to read. Its size and real type are checked in the receipts service. */
export const receiptInput = z.object({ groupId: id, file: z.file("Choose a photo or PDF") });

/** What was read from a receipt, as printed on it. Only fills in the expense form; nothing here is saved as is. */
export const receiptDraft = z.object({
  isReceipt: z.boolean(),
  merchant: z.string().nullable(),
  total: z.string().nullable(),
  currency: z.string().nullable(),
  date: z.string().nullable(),
  category: z.enum(Category),
  lineItems: z.array(z.object({ name: z.string(), amount: z.string() })),
  /** What the reader wasn't sure about, to show as a warning. */
  uncertain: z.string().nullable(),
});
export type ReceiptDraftDTO = z.infer<typeof receiptDraft>;

export const expenseListQuery = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.enum(Category).optional(),
  person: id.optional(),
  cursor: z.string().max(200).optional(),
});
export type ExpenseListQuery = z.infer<typeof expenseListQuery>;

// ── DTOs ──────────────────────────────────────────────────────────────

export type PersonDTO = { id: string; name: string; image: string | null };

export type MemberDTO = PersonDTO & { role: "OWNER" | "MEMBER"; netMinor: number };

export type GroupSummaryDTO = {
  id: string;
  name: string;
  emoji: string;
  kind: GroupKind;
  currency: string;
  memberCount: number;
  members: PersonDTO[];
  viewerNetMinor: number;
  lastActivityAt: string | null;
};

export type TransferDTO = { from: PersonDTO; to: PersonDTO; amountMinor: number };

export type GroupDetailDTO = GroupSummaryDTO & {
  inviteCode: string;
  viewerRole: "OWNER" | "MEMBER";
  memberList: MemberDTO[];
  transfers: TransferDTO[];
  totalSpentMinor: number;
};

export type ExpenseDTO = {
  id: string;
  groupId: string;
  description: string;
  amountMinor: number;
  currency: string;
  date: string;
  category: Category;
  notes: string | null;
  splitMode: SplitMode;
  paidBy: PersonDTO;
  shares: { person: PersonDTO; amountMinor: number; weight: number | null }[];
  /** Positive: the viewer lent this much. Negative: the viewer borrowed. Zero: not involved. */
  viewerEffectMinor: number;
  recurring: boolean;
  createdBy: PersonDTO;
  createdAt: string;
  updatedAt: string;
};

/** Something a new expense can be filled in from. The sheet shows the first few as chips; its description dropdown searches them all. */
export type ExpenseSuggestionDTO = {
  description: string;
  category: Category;
  /** Who usually pays; null keeps the sheet's default payer. */
  paidById: string | null;
  /** Current members from the latest use, or all of them if it was split equally with everyone; empty keeps the sheet's default people. */
  peopleIds: string[];
  /** How the latest use was split. */
  splitMode: SplitMode;
  /** Each person's part of an unequal split, as `splitPersonInput` takes it. Empty when it was equal. */
  splitValues: Record<string, number>;
  /** Only when the last 3 amounts matched. */
  fixedAmountMinor: number | null;
  /** Uses among the group's recent expenses; 0 for starter suggestions. */
  count: number;
};

export type ExpenseRowDTO = Omit<ExpenseDTO, "shares" | "notes" | "createdBy" | "createdAt" | "updatedAt"> & {
  participantCount: number;
  kind: "expense";
};

export type SettlementRowDTO = {
  kind: "settlement";
  id: string;
  groupId: string;
  date: string;
  amountMinor: number;
  currency: string;
  from: PersonDTO;
  to: PersonDTO;
};

export type LedgerRowDTO = ExpenseRowDTO | SettlementRowDTO;

export type ActivityDTO = {
  id: string;
  type: string;
  createdAt: string;
  actor: PersonDTO;
  group: { id: string; name: string; emoji: string };
  description: string | null;
  amountMinor: number | null;
  currency: string | null;
  other: PersonDTO | null;
  /** For payments: who paid. `other` is who was paid. */
  from: PersonDTO | null;
  expenseId: string | null;
};

export type CounterpartyDTO = PersonDTO & {
  /** Per currency: positive = they owe the viewer. */
  balances: { currency: string; netMinor: number }[];
  groups: { id: string; name: string; emoji: string; currency: string; netMinor: number }[];
};
