import { describe, expect, it } from "vitest";
import type { ReceiptDraftDTO } from "@/shared/contracts";
import { draftToForm, fillForm, NOT_A_RECEIPT, type ReceiptFields } from "@/shared/receipt";

const TODAY = "2026-12-12";
const draft = (over: Partial<ReceiptDraftDTO> = {}): ReceiptDraftDTO => ({
  isReceipt: true,
  merchant: "Third Wave Coffee",
  total: "1,240.50",
  currency: "INR",
  date: "2026-12-05",
  category: "FOOD",
  lineItems: [],
  uncertain: null,
  ...over,
});
const form = (over: Partial<ReceiptDraftDTO> = {}, currency = "INR") => draftToForm(draft(over), currency, TODAY);

describe("draftToForm", () => {
  it("fills in what the receipt has, without warnings when all is clear", () => {
    const lineItems = [
      { name: "Flat white", amount: "240.00" },
      { name: " Room 204 ", amount: "1,000.50" },
    ];
    expect(form({ lineItems })).toEqual({
      fields: {
        amount: "1240.5",
        date: "2026-12-05",
        description: "Third Wave Coffee",
        category: "FOOD",
        notes: "Flat white: 240.00\nRoom 204: 1,000.50",
      },
      warnings: [],
    });
  });

  it.each([
    ["1,240.50", "1240.5"],
    ["₹ 340", "340"],
    ["Rs. 340.00", "340"],
    ["Rs.340", "340"],
    ["INR 1,23,456.00", "123456"],
    ["340/-", "340"],
    ["₹0.50", "0.5"],
    ["12,50", "12.5"],
    ["1.240,50", "1240.5"],
  ])("reads the total %s", (total, amount) => {
    expect(form({ total }).fields.amount).toBe(amount);
  });

  it.each([null, "", "0.00", "-340.00", "(340.00)", "340 + tip", "1.240", "12.505", "see bill"])(
    "leaves the amount blank, with a warning, for the total %s",
    (total) => {
      const { fields, warnings } = form({ total });
      expect(fields.amount).toBeUndefined();
      expect(warnings).toEqual(["Couldn't read the total. Enter the amount yourself."]);
    },
  );

  it("uses the group currency's own decimals", () => {
    expect(form({ total: "¥1,240", currency: "JPY" }, "JPY").fields.amount).toBe("1240");
    expect(form({ total: "1,240.50", currency: "JPY" }, "JPY").fields.amount).toBeUndefined();
  });

  it("never converts: another currency leaves the amount blank and says why", () => {
    const { fields, warnings } = form({ total: "56.58", currency: "usd" });
    expect(fields.amount).toBeUndefined();
    expect(fields.description).toBe("Third Wave Coffee");
    expect(warnings).toEqual(["This receipt is in USD (total 56.58), but the group uses INR. Enter the amount yourself."]);
    expect(form({ total: null, currency: "USD" }).warnings).toEqual([
      "This receipt is in USD, but the group uses INR. Enter the amount yourself.",
    ]);
  });

  it("takes the group's currency when the receipt doesn't show one", () => {
    expect(form({ currency: null })).toMatchObject({ fields: { amount: "1240.5" }, warnings: [] });
  });

  it("accepts today, and drops future, impossible and missing dates", () => {
    expect(form({ date: TODAY }).fields.date).toBe(TODAY);
    expect(form({ date: "2024-02-29" }).fields.date).toBe("2024-02-29");
    for (const date of ["2026-12-13", "2026-02-30", "2026-13-01", "05/03/26", "", null]) {
      const { fields, warnings } = form({ date });
      expect(fields.date).toBeUndefined();
      expect(warnings).toEqual(["Couldn't read the date. Check it before saving."]);
    }
  });

  it("guesses the category from the merchant when the reader says Other, and otherwise leaves it", () => {
    expect(form({ category: "OTHER", merchant: "Uber" }).fields.category).toBe("TRANSPORT");
    expect(form({ category: "OTHER", merchant: "Sharma & Sons" }).fields.category).toBeUndefined();
    expect(form({ category: "FUN", merchant: "Uber" }).fields.category).toBe("FUN");
  });

  it("fits the description and note into what an expense can hold", () => {
    expect(form({ merchant: ` A\n${"b".repeat(200)}` }).fields.description).toBe(`A ${"b".repeat(118)}`);
    expect(form({ merchant: "  " }).fields.description).toBeUndefined();
    const lineItems = Array.from({ length: 15 }, (_, i) => ({ name: `${i} ${"x".repeat(50)}`, amount: "10.00" }));
    const notes = form({ lineItems }).fields.notes!;
    expect(notes.length).toBeLessThanOrEqual(500);
    expect(notes.split("\n").every((line) => line.endsWith(": 10.00"))).toBe(true);
  });

  it("passes on what the reader wasn't sure about", () => {
    expect(form({ uncertain: "the total was handwritten" }).warnings).toEqual(["Check this: the total was handwritten"]);
  });

  it("fills nothing when it isn't a receipt", () => {
    expect(form({ isReceipt: false, uncertain: "a cat" })).toEqual({ fields: {}, warnings: [NOT_A_RECEIPT] });
  });
});

describe("fillForm", () => {
  const blank: ReceiptFields = { amount: "", date: TODAY, description: "", category: "OTHER", notes: "" };
  const receipt: ReceiptFields = {
    amount: "1240.5",
    date: "2026-12-05",
    description: "Third Wave Coffee",
    category: "FOOD",
    notes: "Flat white: 240.00",
  };
  const fill = (over: Partial<Parameters<typeof fillForm>[0]> = {}) =>
    fillForm({ before: blank, now: over.before ?? blank, receipt, blank, ...over });

  it("fills a blank form, and leaves alone what the receipt doesn't have", () => {
    expect(fill()).toEqual(receipt);
    const typed = { ...blank, amount: "500", category: "GIFTS" as const };
    expect(fill({ before: typed, receipt: { date: "2026-12-05" } })).toEqual({ ...typed, date: "2026-12-05" });
  });

  it("replaces an amount, date and category from before, but not your own description or note", () => {
    const before: ReceiptFields = {
      amount: "1200",
      date: "2026-12-01",
      description: "Coffee with Ravi",
      category: "FUN",
      notes: "His turn next",
    };
    expect(fill({ before })).toEqual({ ...receipt, description: "Coffee with Ravi", notes: "His turn next" });
  });

  it("keeps what you changed while it was being read", () => {
    const now = { ...blank, amount: "1300", description: "Coffee with Ravi" };
    expect(fill({ now })).toEqual({ ...receipt, amount: "1300", description: "Coffee with Ravi" });
  });

  it("replaces everything an earlier receipt filled in, even when this one has less", () => {
    expect(fill({ before: receipt, previous: receipt, receipt: { amount: "90", description: "Uber" } })).toEqual({
      ...blank,
      amount: "90",
      description: "Uber",
    });
  });
});
