import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, toInputString } from "@/shared/money";

describe("parseAmount", () => {
  it("reads amounts into minor units", () => {
    expect(parseAmount("1240", "INR")).toBe(124_000);
    expect(parseAmount("1,240.5", "INR")).toBe(124_050);
    expect(parseAmount("0.05", "USD")).toBe(5);
    expect(parseAmount(".5", "INR")).toBe(50);
    expect(parseAmount(" 1 200 ", "INR")).toBe(120_000);
    expect(parseAmount("1500", "JPY")).toBe(1500);
  });

  it("rejects what isn't an amount", () => {
    for (const bad of ["", ".", "abc", "-5", "1.234", "1e3", "12.3.4"]) expect(parseAmount(bad, "INR")).toBeNull();
    expect(parseAmount("1.5", "JPY")).toBeNull();
  });
});

describe("formatMoney", () => {
  it("groups rupees in lakhs and drops decimals on whole amounts", () => {
    expect(formatMoney(120_000_00, "INR")).toBe("₹1,20,000");
    expect(formatMoney(1_200_00, "INR")).toBe("₹1,200");
  });

  it("keeps decimals when there are paise", () => {
    expect(formatMoney(1_240_50, "INR")).toBe("₹1,240.50");
  });

  it("never shows a sign", () => {
    expect(formatMoney(-500_00, "INR")).toBe("₹500");
  });

  it("rounds to whole units when asked", () => {
    expect(formatMoney(58_558_62, "INR", { whole: true })).toBe("₹58,559");
    expect(formatMoney(12_50, "USD", { whole: true })).toBe("$13");
  });

  it("formats other currencies", () => {
    expect(formatMoney(2_400_00, "THB")).toBe("฿2,400");
    expect(formatMoney(12_50, "USD")).toBe("$12.50");
  });
});

describe("toInputString", () => {
  it("round-trips with parseAmount", () => {
    for (const minor of [1, 50, 100, 124_050, 7_800_000]) expect(parseAmount(toInputString(minor, "INR"), "INR")).toBe(minor);
    expect(toInputString(124_050, "INR")).toBe("1240.5");
    expect(toInputString(1500, "JPY")).toBe("1500");
  });
});
