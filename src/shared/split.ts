import { SplitMode } from "./enums";

export { SplitMode };

export type SplitInput = { userId: string; value?: number | null };
export type SplitShare = { userId: string; amountMinor: number; weight: number | null };
export type SplitResult = { ok: true; shares: SplitShare[] } | { ok: false; error: string };

/**
 * Distributes `total` across `weights` so the parts always add up to `total` exactly.
 * Leftover minor units go to the largest fractional remainders, earliest first on ties.
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (total * w) / sum);
  const parts = exact.map(Math.floor);
  let leftover = total - parts.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, frac: x - Math.floor(x) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (leftover <= 0) break;
    parts[i] += 1;
    leftover -= 1;
  }
  return parts;
}

/**
 * Turns a split as entered into each person's share.
 * - EQUAL: value ignored.
 * - EXACT: value is the share in minor units; must add up to the total.
 * - PERCENT: value is basis points (100% = 10000); must add up to 10000.
 * - SHARES: value is a positive whole number of shares.
 */
export function computeSplit(mode: SplitMode, total: number, people: SplitInput[]): SplitResult {
  if (!Number.isSafeInteger(total) || total <= 0) return { ok: false, error: "Enter an amount" };
  if (people.length === 0) return { ok: false, error: "Pick at least one person" };
  if (new Set(people.map((p) => p.userId)).size !== people.length) return { ok: false, error: "Someone is listed twice" };

  switch (mode) {
    case SplitMode.EQUAL: {
      const parts = allocate(
        total,
        people.map(() => 1),
      );
      return { ok: true, shares: people.map((p, i) => ({ userId: p.userId, amountMinor: parts[i], weight: null })) };
    }
    case SplitMode.EXACT: {
      const values = people.map((p) => p.value ?? 0);
      if (values.some((v) => !Number.isSafeInteger(v) || v < 0)) return { ok: false, error: "Amounts can't be negative" };
      const sum = values.reduce((a, b) => a + b, 0);
      if (sum !== total)
        return { ok: false, error: sum < total ? "Amounts add up to less than the total" : "Amounts add up to more than the total" };
      const shares = people.map((p, i) => ({ userId: p.userId, amountMinor: values[i], weight: null })).filter((s) => s.amountMinor > 0);
      return shares.length ? { ok: true, shares } : { ok: false, error: "Pick at least one person" };
    }
    case SplitMode.PERCENT: {
      const values = people.map((p) => p.value ?? 0);
      if (values.some((v) => !Number.isSafeInteger(v) || v < 0)) return { ok: false, error: "Percentages can't be negative" };
      const sum = values.reduce((a, b) => a + b, 0);
      if (sum !== 10_000) return { ok: false, error: "Percentages must add up to 100%" };
      const parts = allocate(total, values);
      const shares = people.map((p, i) => ({ userId: p.userId, amountMinor: parts[i], weight: values[i] })).filter((s) => s.weight > 0);
      return { ok: true, shares };
    }
    case SplitMode.SHARES: {
      const values = people.map((p) => p.value ?? 0);
      if (values.some((v) => !Number.isSafeInteger(v) || v < 0)) return { ok: false, error: "Shares must be whole numbers" };
      if (values.every((v) => v === 0)) return { ok: false, error: "Give someone at least one share" };
      const parts = allocate(total, values);
      const shares = people.map((p, i) => ({ userId: p.userId, amountMinor: parts[i], weight: values[i] })).filter((s) => s.weight > 0);
      return { ok: true, shares };
    }
  }
}
