import { describe, expect, it } from "vitest";
import { Category, GroupKind } from "@/shared/enums";
import { buildSuggestions, CHIP_LIMIT, matchSuggestions, starterSuggestions, type SuggestionSource } from "@/shared/suggestions";

const MEMBERS = ["asha", "ben", "cara"];

/** Rows are newest first, as the repository returns them. */
function row(description: string, over: Partial<SuggestionSource> = {}): SuggestionSource {
  return { description, category: Category.OTHER, amountMinor: 100, paidById: "asha", peopleIds: ["asha", "ben"], ...over };
}

describe("buildSuggestions", () => {
  it("ranks by how often a description repeats, then by recency", () => {
    const rows = [row("Coffee"), row("Rent"), row("Groceries"), row("Groceries"), row("Rent"), row("Groceries"), row("Wifi")];
    expect(buildSuggestions(rows, MEMBERS).map((s) => [s.description, s.count])).toEqual([
      ["Groceries", 3],
      ["Rent", 2],
      ["Coffee", 1],
      ["Wifi", 1],
    ]);
  });

  it("breaks a tie in count by the most recent use", () => {
    const rows = [row("Wifi"), row("Rent"), row("Rent"), row("Wifi")];
    expect(buildSuggestions(rows, MEMBERS).map((s) => s.description)).toEqual(["Wifi", "Rent"]);
  });

  it("merges case and spacing variants, showing the latest spelling", () => {
    const rows = [row("  Big   Basket "), row("big basket"), row("BIG BASKET")];
    const [only, ...rest] = buildSuggestions(rows, MEMBERS);
    expect(rest).toEqual([]);
    expect(only).toMatchObject({ description: "Big Basket", count: 3 });
  });

  it("takes category and people from the latest use, and the payer who paid most often", () => {
    const rows = [
      row("Dinner", { category: Category.FOOD, paidById: "ben", peopleIds: ["asha", "cara"] }),
      row("Dinner", { category: Category.OTHER, paidById: "asha", peopleIds: ["asha", "ben"] }),
      row("Dinner", { category: Category.OTHER, paidById: "asha", peopleIds: ["asha", "ben", "cara"] }),
    ];
    expect(buildSuggestions(rows, MEMBERS)[0]).toMatchObject({
      category: Category.FOOD,
      paidById: "asha",
      peopleIds: ["asha", "cara"],
    });
  });

  it("gives a tie in payers to whoever paid most recently", () => {
    const rows = [
      row("Cab", { paidById: "cara" }),
      row("Cab", { paidById: "ben" }),
      row("Cab", { paidById: "ben" }),
      row("Cab", { paidById: "cara" }),
    ];
    expect(buildSuggestions(rows, MEMBERS)[0].paidById).toBe("cara");
  });

  it("keeps only current members", () => {
    const rows = [
      row("Rent", { paidById: "dev", peopleIds: ["asha", "dev", "ben"] }),
      row("Rent", { paidById: "dev" }),
      row("Rent", { paidById: "ben" }),
    ];
    // Dev paid most often but has left, so the usual payer is the most frequent current member.
    expect(buildSuggestions(rows, MEMBERS)[0]).toMatchObject({ paidById: "ben", peopleIds: ["asha", "ben"] });
  });

  it("leaves payer and people to the sheet's defaults when none of them are members any more", () => {
    const rows = [row("Old trip", { paidById: "dev", peopleIds: ["dev", "eli"] })];
    expect(buildSuggestions(rows, MEMBERS)[0]).toMatchObject({ paidById: null, peopleIds: [] });
  });

  it("sets a fixed amount only when the last 3 amounts match", () => {
    const fixed = (amounts: number[]) =>
      buildSuggestions(
        amounts.map((amountMinor) => row("Rent", { amountMinor })),
        MEMBERS,
      )[0].fixedAmountMinor;
    expect(fixed([25_000_00, 25_000_00, 25_000_00])).toBe(25_000_00);
    expect(fixed([26_000_00, 26_000_00, 26_000_00, 25_000_00])).toBe(26_000_00);
    expect(fixed([25_000_00, 25_000_00])).toBeNull();
    expect(fixed([26_000_00, 25_000_00, 25_000_00, 25_000_00])).toBeNull();
    expect(fixed([25_000_00, 26_000_00, 25_000_00])).toBeNull();
  });

  it("returns every description, with ones used 2+ times ahead of one-offs for the chips", () => {
    const oneOffs = ["A", "B", "C", "D", "E", "F", "G"].map((d) => row(d));
    const repeats = [row("Milk"), row("Milk")];
    const suggestions = buildSuggestions([...oneOffs, ...repeats], MEMBERS);
    expect(suggestions).toHaveLength(8);
    expect(suggestions.slice(0, CHIP_LIMIT).map((s) => s.description)).toEqual(["Milk", "A", "B", "C", "D", "E"]);
  });

  it("returns nothing for no history, and skips blank descriptions", () => {
    expect(buildSuggestions([], MEMBERS)).toEqual([]);
    expect(buildSuggestions([row("   ")], MEMBERS)).toEqual([]);
  });
});

describe("starterSuggestions", () => {
  it("gives each group kind its agreed chips with their categories", () => {
    const starters = (kind: GroupKind) => starterSuggestions(kind).map((s) => [s.description, s.category]);
    expect(starters(GroupKind.HOME)).toEqual([
      ["Rent", "RENT"],
      ["Groceries", "GROCERIES"],
      ["Electricity", "UTILITIES"],
      ["Wifi", "UTILITIES"],
      ["Maid", "UTILITIES"],
    ]);
    expect(starters(GroupKind.TRIP)).toEqual([
      ["Food", "FOOD"],
      ["Cab", "TRANSPORT"],
      ["Stay", "STAYS"],
      ["Tickets", "TRAVEL"],
      ["Drinks", "FOOD"],
    ]);
    expect(starters(GroupKind.COUPLE)).toEqual([
      ["Groceries", "GROCERIES"],
      ["Dinner", "FOOD"],
      ["Movies", "FUN"],
      ["Rent", "RENT"],
    ]);
    expect(starters(GroupKind.WORK)).toEqual([
      ["Lunch", "FOOD"],
      ["Coffee", "FOOD"],
      ["Cab", "TRANSPORT"],
      ["Team outing", "FUN"],
    ]);
    expect(starters(GroupKind.OTHER)).toEqual([
      ["Food", "FOOD"],
      ["Cab", "TRANSPORT"],
      ["Groceries", "GROCERIES"],
      ["Drinks", "FOOD"],
    ]);
  });

  it("sets no amount, payer or people", () => {
    for (const kind of Object.values(GroupKind)) {
      for (const s of starterSuggestions(kind)) {
        expect(s).toMatchObject({ fixedAmountMinor: null, paidById: null, peopleIds: [], count: 0 });
      }
    }
  });
});

describe("matchSuggestions", () => {
  const list = buildSuggestions(
    ["Blinkit groceries", "Groceries", "Uber", "Rent", "Big Basket", "Gross bill"].map((d) => row(d)),
    MEMBERS,
  );
  const match = (typed: string, limit?: number) => matchSuggestions(list, typed, limit).map((s) => s.description);

  it("matches word starts first, then anywhere, ignoring case and spacing", () => {
    expect(match("gro")).toEqual(["Blinkit groceries", "Groceries", "Gross bill"]);
    expect(match("  UB ")).toEqual(["Uber"]);
    expect(match("ask")).toEqual(["Big Basket"]);
    expect(match("big   bas")).toEqual(["Big Basket"]);
  });

  it("returns nothing for empty input or no match, and stops at the limit", () => {
    expect(match("")).toEqual([]);
    expect(match("   ")).toEqual([]);
    expect(match("xyz")).toEqual([]);
    expect(match("r", 2)).toHaveLength(2);
  });
});
