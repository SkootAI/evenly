import { describe, expect, it } from "vitest";
import { simplifyDebts } from "@/shared/debts";

function apply(net: Map<string, number>, transfers: ReturnType<typeof simplifyDebts>) {
  const after = new Map(net);
  for (const t of transfers) {
    after.set(t.from, (after.get(t.from) ?? 0) + t.amountMinor);
    after.set(t.to, (after.get(t.to) ?? 0) - t.amountMinor);
  }
  return after;
}

/** Deterministic pseudo-random nets that add up to zero. */
function randomNets(n: number, seed: number) {
  let x = seed;
  const next = () => (x = (x * 1103515245 + 12345) % 2 ** 31);
  const net = new Map<string, number>();
  let total = 0;
  for (let i = 0; i < n - 1; i++) {
    const v = (next() % 200_000) - 100_000;
    net.set(`u${i}`, v);
    total += v;
  }
  net.set(`u${n - 1}`, -total);
  return net;
}

describe("simplifyDebts", () => {
  it("settles everyone to zero in at most n-1 payments", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const net = randomNets(2 + (seed % 12), seed);
      const transfers = simplifyDebts(net);
      expect(transfers.length).toBeLessThanOrEqual(net.size - 1);
      expect(transfers.every((t) => t.amountMinor > 0 && t.from !== t.to)).toBe(true);
      for (const v of apply(net, transfers).values()) expect(v).toBe(0);
    }
  });

  it("is deterministic", () => {
    const net = randomNets(9, 7);
    expect(simplifyDebts(net)).toEqual(simplifyDebts(new Map([...net].reverse())));
  });

  it("pays the biggest creditor from the biggest debtor first", () => {
    const net = new Map([
      ["a", 500],
      ["b", -300],
      ["c", -200],
    ]);
    expect(simplifyDebts(net)).toEqual([
      { from: "b", to: "a", amountMinor: 300 },
      { from: "c", to: "a", amountMinor: 200 },
    ]);
  });

  it("returns nothing when everyone is square", () => {
    expect(
      simplifyDebts(
        new Map([
          ["a", 0],
          ["b", 0],
        ]),
      ),
    ).toEqual([]);
    expect(simplifyDebts(new Map())).toEqual([]);
  });
});
