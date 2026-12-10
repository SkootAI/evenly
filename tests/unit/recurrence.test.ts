import { describe, expect, it } from "vitest";
import { nextMonthly } from "@/shared/recurrence";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date) => x.toISOString().slice(0, 10);

describe("nextMonthly", () => {
  it("moves to the same day next month", () => {
    expect(iso(nextMonthly(d("2026-03-05"), 5))).toBe("2026-04-05");
  });

  it("clamps to the end of shorter months, then returns to the day", () => {
    expect(iso(nextMonthly(d("2026-01-31"), 31))).toBe("2026-02-28");
    expect(iso(nextMonthly(d("2028-01-31"), 31))).toBe("2028-02-29");
    expect(iso(nextMonthly(d("2026-02-28"), 31))).toBe("2026-03-31");
    expect(iso(nextMonthly(d("2026-03-31"), 31))).toBe("2026-04-30");
  });

  it("rolls over the year", () => {
    expect(iso(nextMonthly(d("2026-12-15"), 15))).toBe("2027-01-15");
  });
});
