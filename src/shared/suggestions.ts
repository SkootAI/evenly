import { Category, GroupKind, SplitMode } from "./enums";
import type { ExpenseSuggestionDTO } from "./contracts";

/** How many suggestions the sheet shows as chips. The description dropdown searches the rest too. */
export const CHIP_LIMIT = 6;

/** How many recent expenses suggestions are learned from. */
export const SUGGESTION_HISTORY = 200;

/** A past expense, as suggestions need it. */
export type SuggestionSource = {
  description: string;
  category: Category;
  amountMinor: number;
  paidById: string;
  peopleIds: string[];
  /** Whether that was everyone in the group at the time; see `wasEveryone`. */
  everyone: boolean;
  splitMode: SplitMode;
  /** Each person's part, as entered: minor units, basis points or shares. Ignored for an equal split. */
  splitValues: Record<string, number>;
};

/** Whether these people were the whole group at `at`, so that people who have joined since belong in the next one too. */
export function wasEveryone(peopleIds: string[], at: Date, memberships: { userId: string; joinedAt: Date; leftAt: Date | null }[]) {
  return memberships.every((m) => m.joinedAt > at || (m.leftAt !== null && m.leftAt <= at) || peopleIds.includes(m.userId));
}

/** Case and spacing don't make a different expense: " Groceries" and "groceries" are the same. */
export function normaliseDescription(description: string) {
  return description.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * A group's usual expenses, best first: grouped by description, ranked by how often each repeats, then by how
 * recently it was used. `rows` must be newest first. Only people in `activeMemberIds` are suggested.
 */
export function buildSuggestions(rows: SuggestionSource[], activeMemberIds: Iterable<string>): ExpenseSuggestionDTO[] {
  const members = new Set(activeMemberIds);
  // A Map keeps insertion order, so each description sits where it was first seen: its most recent use.
  const byDescription = new Map<string, SuggestionSource[]>();
  for (const row of rows) {
    const key = normaliseDescription(row.description);
    if (!key) continue;
    const uses = byDescription.get(key);
    if (uses) uses.push(row);
    else byDescription.set(key, [row]);
  }
  return [...byDescription.values()]
    .map((uses, recency) => ({ uses, recency }))
    .sort((a, b) => b.uses.length - a.uses.length || a.recency - b.recency)
    .map(({ uses }) => toSuggestion(uses, members));
}

/** `uses` is newest first. */
function toSuggestion(uses: SuggestionSource[], members: Set<string>): ExpenseSuggestionDTO {
  const [latest, second, third] = uses;
  const fixed = third !== undefined && latest.amountMinor === second.amountMinor && second.amountMinor === third.amountMinor;
  const equal = latest.splitMode === SplitMode.EQUAL;
  // An unequal split has no part for someone new, so only an equal one grows with the group.
  const peopleIds = equal && latest.everyone ? [...members] : latest.peopleIds.filter((id) => members.has(id));
  return {
    description: latest.description.trim().replace(/\s+/g, " "),
    category: latest.category,
    paidById: usualPayer(uses, members),
    peopleIds,
    splitMode: latest.splitMode,
    splitValues: equal ? {} : Object.fromEntries(peopleIds.map((id) => [id, latest.splitValues[id]])),
    fixedAmountMinor: fixed ? latest.amountMinor : null,
    count: uses.length,
  };
}

/** Suggestions matching what's typed, for the description dropdown: the same description first, then word starts, then anywhere, each in the list's order. */
export function matchSuggestions(suggestions: ExpenseSuggestionDTO[], typed: string, limit = 5): ExpenseSuggestionDTO[] {
  const q = normaliseDescription(typed);
  if (!q) return [];
  const same: ExpenseSuggestionDTO[] = [];
  const starts: ExpenseSuggestionDTO[] = [];
  const inside: ExpenseSuggestionDTO[] = [];
  for (const s of suggestions) {
    const text = normaliseDescription(s.description);
    if (text === q) same.push(s);
    else if (text.startsWith(q) || text.split(" ").some((word) => word.startsWith(q))) starts.push(s);
    else if (text.includes(q)) inside.push(s);
  }
  return [...same, ...starts, ...inside].slice(0, limit);
}

/** The current member who paid most often; a tie goes to whoever paid most recently. */
function usualPayer(uses: SuggestionSource[], members: Set<string>): string | null {
  const counts = new Map<string, number>();
  for (const use of uses) {
    if (members.has(use.paidById)) counts.set(use.paidById, (counts.get(use.paidById) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [id, n] of counts) if (best === null || n > counts.get(best)!) best = id;
  return best;
}

const STARTERS: Record<GroupKind, [string, Category][]> = {
  HOME: [
    ["Rent", Category.RENT],
    ["Groceries", Category.GROCERIES],
    ["Electricity", Category.UTILITIES],
    ["Wifi", Category.UTILITIES],
    ["Maid", Category.UTILITIES],
  ],
  TRIP: [
    ["Food", Category.FOOD],
    ["Cab", Category.TRANSPORT],
    ["Stay", Category.STAYS],
    ["Tickets", Category.TRAVEL],
    ["Drinks", Category.FOOD],
  ],
  COUPLE: [
    ["Groceries", Category.GROCERIES],
    ["Dinner", Category.FOOD],
    ["Movies", Category.FUN],
    ["Rent", Category.RENT],
  ],
  WORK: [
    ["Lunch", Category.FOOD],
    ["Coffee", Category.FOOD],
    ["Cab", Category.TRANSPORT],
    ["Team outing", Category.FUN],
  ],
  OTHER: [
    ["Food", Category.FOOD],
    ["Cab", Category.TRANSPORT],
    ["Groceries", Category.GROCERIES],
    ["Drinks", Category.FOOD],
  ],
};

/** For a group with no history yet. They set the description and category only. */
export function starterSuggestions(kind: GroupKind): ExpenseSuggestionDTO[] {
  return STARTERS[kind].map(([description, category]) => ({
    description,
    category,
    paidById: null,
    peopleIds: [],
    splitMode: SplitMode.EQUAL,
    splitValues: {},
    fixedAmountMinor: null,
    count: 0,
  }));
}
