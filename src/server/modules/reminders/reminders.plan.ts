import type { CounterpartyDTO } from "@/shared/contracts";
import { minorDigits } from "@/shared/money";

export type WeeklyRecipient = { id: string; name: string; remindersEnabled: boolean };

/** What someone owes in one group, and to whom. */
export type WeeklyLine = {
  group: { id: string; name: string; emoji: string };
  currency: string;
  amountMinor: number;
  to: { name: string; amountMinor: number }[];
};

/**
 * Who gets the weekly settle-up email, and what it lists. Only people who owe get one, with one line per
 * group where they owe at least one whole unit of its currency (₹1, $1, ¥1); smaller leftovers from uneven
 * splits are dropped. Opted-out, square and only-owed people get nothing, and so does anyone left with no lines.
 */
export function planWeeklyReminders<U extends WeeklyRecipient>(users: U[], owingByUser: Map<string, CounterpartyDTO[]>) {
  const plans: { user: U; lines: WeeklyLine[] }[] = [];
  for (const user of users) {
    if (!user.remindersEnabled) continue;
    const byGroup = new Map<string, WeeklyLine>();
    for (const person of owingByUser.get(user.id) ?? []) {
      for (const g of person.groups) {
        if (g.netMinor >= 0) continue; // they owe the user here, or are square
        const line = byGroup.get(g.id) ?? {
          group: { id: g.id, name: g.name, emoji: g.emoji },
          currency: g.currency,
          amountMinor: 0,
          to: [],
        };
        line.amountMinor += -g.netMinor;
        line.to.push({ name: person.name, amountMinor: -g.netMinor });
        byGroup.set(g.id, line);
      }
    }
    const lines = [...byGroup.values()]
      .filter((l) => l.amountMinor >= 10 ** minorDigits(l.currency))
      .sort((a, b) => a.currency.localeCompare(b.currency) || b.amountMinor - a.amountMinor);
    for (const l of lines) l.to.sort((a, b) => b.amountMinor - a.amountMinor);
    if (lines.length) plans.push({ user, lines });
  }
  return plans;
}
