import { suggestCategory } from "./categories";
import type { ReceiptDraftDTO } from "./contracts";
import { dateOnly, toDateInput } from "./dates";
import { Category } from "./enums";
import { parseAmount, toInputString } from "./money";

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
export const RECEIPT_TOO_LARGE = "That file is too large. The limit is 5 MB.";
export const NOT_A_RECEIPT = "This doesn't look like a receipt";

/** The parts of the expense form a receipt can fill in, as the form holds them. */
export type ReceiptFields = { amount: string; date: string; description: string; category: Category; notes: string };
/** `fields` has only what could be used; `warnings` says what to check or enter by hand. */
export type ReceiptForm = { fields: Partial<ReceiptFields>; warnings: string[] };

/** A printed total as a plain number: "₹ 340", "Rs. 1,240.50" and "340/-", and "12,50" where the comma marks the decimals. */
function plainNumber(total: string): string {
  const number = total
    .replace(/[\p{L}\p{Sc}]+\.?/gu, "")
    .replace(/\/-\s*$/, "")
    .trim();
  // Thousands always end in three digits, so a comma before the last one or two is a decimal comma.
  const decimalComma = /^([\d.\s]+),(\d{1,2})$/.exec(number);
  return decimalComma ? `${decimalComma[1].replace(/\./g, "")}.${decimalComma[2]}` : number;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = dateOnly(value);
  return !Number.isNaN(date.getTime()) && toDateInput(date) === value;
}

/** One item per line, as many whole lines as a note can hold. */
function itemLines(items: ReceiptDraftDTO["lineItems"]): string {
  let notes = "";
  for (const { name, amount } of items) {
    const next = `${notes}${notes && "\n"}${name.trim()}: ${amount.trim()}`;
    if (next.length > 500) break;
    notes = next;
  }
  return notes;
}

/** Turns what was read into form values. Amounts in another currency are never converted: the amount is left for the user to enter. */
export function draftToForm(draft: ReceiptDraftDTO, groupCurrency: string, today: string): ReceiptForm {
  if (!draft.isReceipt) return { fields: {}, warnings: [NOT_A_RECEIPT] };
  const fields: Partial<ReceiptFields> = {};
  const warnings: string[] = [];

  const currency = draft.currency?.trim().toUpperCase();
  if (currency && currency !== groupCurrency) {
    const total = draft.total ? ` (total ${draft.total})` : "";
    warnings.push(`This receipt is in ${currency}${total}, but the group uses ${groupCurrency}. Enter the amount yourself.`);
  } else {
    const minor = draft.total ? parseAmount(plainNumber(draft.total), groupCurrency) : null;
    if (minor) fields.amount = toInputString(minor, groupCurrency);
    else warnings.push("Couldn't read the total. Enter the amount yourself.");
  }

  if (draft.date && isCalendarDate(draft.date) && draft.date <= today) fields.date = draft.date;
  else warnings.push("Couldn't read the date. Check it before saving.");

  const merchant = draft.merchant?.replace(/\s+/g, " ").trim().slice(0, 120);
  if (merchant) fields.description = merchant;

  const category = draft.category === Category.OTHER ? suggestCategory(merchant ?? "") : draft.category;
  if (category) fields.category = category;

  const notes = itemLines(draft.lineItems);
  if (notes) fields.notes = notes;

  if (draft.uncertain?.trim()) warnings.push(`Check this: ${draft.uncertain.trim()}`);
  return { fields, warnings };
}

/**
 * The form once a receipt has been read. The receipt sets the amount, date and category it has, and the description
 * and note unless you wrote your own. What you changed while it was being read stays. What an earlier receipt filled
 * in never outlives it: it's replaced, or goes back to blank.
 */
export function fillForm(form: {
  /** When the read started. */
  before: ReceiptFields;
  now: ReceiptFields;
  receipt: Partial<ReceiptFields>;
  /** What the last receipt filled in, if this isn't the first. */
  previous?: Partial<ReceiptFields>;
  blank: ReceiptFields;
}): ReceiptFields {
  const { before, now, receipt, previous, blank } = form;
  const value = <K extends keyof ReceiptFields>(key: K, yoursStays: boolean): ReceiptFields[K] => {
    if (now[key] !== before[key]) return now[key];
    const yours = now[key] !== blank[key] && now[key] !== previous?.[key];
    if (yours && yoursStays) return now[key];
    return receipt[key] ?? (yours ? now[key] : blank[key]);
  };
  return {
    amount: value("amount", false),
    date: value("date", false),
    category: value("category", false),
    description: value("description", true),
    notes: value("notes", true),
  };
}
