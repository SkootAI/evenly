import { describe, expect, it } from "vitest";
import { allocate, computeSplit, SplitMode } from "@/shared/split";

const people = (...ids: string[]) => ids.map((userId) => ({ userId }));
const sum = (xs: { amountMinor: number }[]) => xs.reduce((a, b) => a + b.amountMinor, 0);

describe("allocate", () => {
  it("always adds up to the total", () => {
    for (const total of [1, 7, 100, 9_999, 123_457]) {
      for (const weights of [[1, 1, 1], [3, 2, 2, 2], [1], [5, 1], [1, 1, 1, 1, 1, 1, 1]]) {
        expect(allocate(total, weights).reduce((a, b) => a + b, 0)).toBe(total);
      }
    }
  });

  it("gives leftover units to the earliest on ties", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });

  it("returns zeros when weights are all zero", () => {
    expect(allocate(100, [0, 0])).toEqual([0, 0]);
  });
});

describe("computeSplit", () => {
  it("splits equally, rounding to the paisa", () => {
    const r = computeSplit(SplitMode.EQUAL, 100_00, people("a", "b", "c"));
    expect(r.ok && r.shares.map((s) => s.amountMinor)).toEqual([3334, 3333, 3333]);
    expect(r.ok && sum(r.shares)).toBe(100_00);
  });

  it("takes exact amounts that add up", () => {
    const r = computeSplit(SplitMode.EXACT, 1000, [
      { userId: "a", value: 600 },
      { userId: "b", value: 400 },
    ]);
    expect(r).toEqual({
      ok: true,
      shares: [
        { userId: "a", amountMinor: 600, weight: null },
        { userId: "b", amountMinor: 400, weight: null },
      ],
    });
  });

  it("drops people with a zero exact amount", () => {
    const r = computeSplit(SplitMode.EXACT, 1000, [
      { userId: "a", value: 1000 },
      { userId: "b", value: 0 },
    ]);
    expect(r.ok && r.shares.map((s) => s.userId)).toEqual(["a"]);
  });

  it("rejects exact amounts that don't add up", () => {
    expect(computeSplit(SplitMode.EXACT, 1000, [{ userId: "a", value: 900 }])).toEqual({
      ok: false,
      error: "Amounts add up to less than the total",
    });
    expect(computeSplit(SplitMode.EXACT, 1000, [{ userId: "a", value: 1100 }])).toEqual({
      ok: false,
      error: "Amounts add up to more than the total",
    });
  });

  it("splits by percent in basis points", () => {
    const r = computeSplit(SplitMode.PERCENT, 999, [
      { userId: "a", value: 5000 },
      { userId: "b", value: 2500 },
      { userId: "c", value: 2500 },
    ]);
    expect(r.ok && sum(r.shares)).toBe(999);
    expect(r.ok && r.shares.map((s) => s.weight)).toEqual([5000, 2500, 2500]);
  });

  it("rejects percentages that aren't 100%", () => {
    expect(computeSplit(SplitMode.PERCENT, 1000, [{ userId: "a", value: 9000 }]).ok).toBe(false);
  });

  it("splits by shares", () => {
    const r = computeSplit(SplitMode.SHARES, 78_000_00, [
      { userId: "a", value: 2 },
      { userId: "b", value: 1 },
      { userId: "c", value: 1 },
      { userId: "d", value: 1 },
    ]);
    expect(r.ok && r.shares.map((s) => s.amountMinor)).toEqual([31_200_00, 15_600_00, 15_600_00, 15_600_00]);
  });

  it("leaves out people with zero shares, and needs at least one share", () => {
    const r = computeSplit(SplitMode.SHARES, 100, [
      { userId: "a", value: 1 },
      { userId: "b", value: 0 },
    ]);
    expect(r.ok && r.shares.map((s) => s.userId)).toEqual(["a"]);
    expect(computeSplit(SplitMode.SHARES, 100, [{ userId: "a", value: 0 }]).ok).toBe(false);
  });

  it("rejects bad input", () => {
    expect(computeSplit(SplitMode.EQUAL, 0, people("a")).ok).toBe(false);
    expect(computeSplit(SplitMode.EQUAL, 10.5, people("a")).ok).toBe(false);
    expect(computeSplit(SplitMode.EQUAL, 100, []).ok).toBe(false);
    expect(computeSplit(SplitMode.EQUAL, 100, people("a", "a")).ok).toBe(false);
    expect(
      computeSplit(SplitMode.EXACT, 100, [
        { userId: "a", value: -1 },
        { userId: "b", value: 101 },
      ]).ok,
    ).toBe(false);
  });

  it("always sums to the total, whatever the mode", () => {
    for (let total = 1; total < 500; total += 7) {
      for (const mode of [SplitMode.EQUAL, SplitMode.SHARES] as const) {
        const r = computeSplit(
          mode,
          total,
          ["a", "b", "c", "d", "e", "f", "g"].map((userId, i) => ({ userId, value: (i % 3) + 1 })),
        );
        expect(r.ok && sum(r.shares)).toBe(total);
      }
    }
  });
});
