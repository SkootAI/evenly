import { describe, expect, it } from "vitest";
import type { CounterpartyDTO } from "@/shared/contracts";
import { isoWeekKey } from "@/shared/dates";
import { nudgeEmail, weeklyEmail } from "@/server/modules/reminders/reminders.email";
import { planWeeklyReminders } from "@/server/modules/reminders/reminders.plan";

type Group = CounterpartyDTO["groups"][number];

const group = (id: string, currency: string, netMinor: number): Group => ({ id, name: id, emoji: "🏠", currency, netMinor });
const person = (id: string, groups: Group[]): CounterpartyDTO => ({ id, name: id, image: null, balances: [], groups });
const user = (id: string, remindersEnabled = true) => ({ id, name: id, remindersEnabled });

/** Plans for one user, keyed by what they owe (negative netMinor = the user owes that person). */
function planFor(owing: CounterpartyDTO[], remindersEnabled = true) {
  return planWeeklyReminders([user("ben", remindersEnabled)], new Map([["ben", owing]]));
}

describe("planWeeklyReminders", () => {
  it("lists one line per group, with what is owed there, in its currency", () => {
    const plans = planFor([
      person("Asha", [group("flat", "INR", -60_000), group("tokyo", "JPY", -1_500)]),
      person("Cara", [group("trip", "USD", -1_250)]),
    ]);
    expect(plans).toHaveLength(1);
    expect(plans[0].user.id).toBe("ben");
    expect(plans[0].lines.map((l) => [l.group.id, l.currency, l.amountMinor, l.to])).toEqual([
      ["flat", "INR", 60_000, [{ name: "Asha", amountMinor: 60_000 }]],
      ["tokyo", "JPY", 1_500, [{ name: "Asha", amountMinor: 1_500 }]],
      ["trip", "USD", 1_250, [{ name: "Cara", amountMinor: 1_250 }]],
    ]);
  });

  it("adds up what is owed to several people in the same group, biggest first", () => {
    const [plan] = planFor([person("Asha", [group("flat", "INR", -20_000)]), person("Cara", [group("flat", "INR", -30_000)])]);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0].amountMinor).toBe(50_000);
    expect(plan.lines[0].to).toEqual([
      { name: "Cara", amountMinor: 30_000 },
      { name: "Asha", amountMinor: 20_000 },
    ]);
  });

  it("skips people who turned reminders off", () => {
    expect(planFor([person("Asha", [group("flat", "INR", -60_000)])], false)).toEqual([]);
  });

  it("skips people who are square", () => {
    expect(planFor([])).toEqual([]);
    expect(planWeeklyReminders([user("ben")], new Map())).toEqual([]);
  });

  it("skips people who are only owed", () => {
    expect(planFor([person("Asha", [group("flat", "INR", 60_000)]), person("Cara", [group("trip", "USD", 500)])])).toEqual([]);
  });

  it("lists only the groups where they owe, not where they are owed", () => {
    const [plan] = planFor([person("Asha", [group("flat", "INR", 60_000), group("trip", "INR", -25_000)])]);
    expect(plan.lines.map((l) => l.group.id)).toEqual(["trip"]);
  });

  it("drops lines under one whole unit of the group's currency", () => {
    const [plan] = planFor([
      person("Asha", [
        group("inr-33-paise", "INR", -33),
        group("inr-1-rupee", "INR", -100),
        group("usd-99-cents", "USD", -99),
        group("jpy-1-yen", "JPY", -1),
      ]),
    ]);
    expect(plan.lines.map((l) => l.group.id).sort()).toEqual(["inr-1-rupee", "jpy-1-yen"]);
  });

  it("applies the minimum to the group's total, not to each person", () => {
    const [plan] = planFor([person("Asha", [group("flat", "INR", -60)]), person("Cara", [group("flat", "INR", -50)])]);
    expect(plan.lines[0].amountMinor).toBe(110);
  });

  it("sends nothing when only small leftovers are owed", () => {
    expect(planFor([person("Asha", [group("flat", "INR", -33)]), person("Cara", [group("trip", "USD", -99)])])).toEqual([]);
  });

  it("plans each user on their own", () => {
    const plans = planWeeklyReminders(
      [user("ben"), user("asha"), user("dev", false)],
      new Map([
        ["ben", [person("asha", [group("flat", "INR", -60_000)])]],
        ["asha", [person("ben", [group("flat", "INR", 60_000)])]],
        ["dev", [person("asha", [group("trip", "INR", -10_000)])]],
      ]),
    );
    expect(plans.map((p) => p.user.id)).toEqual(["ben"]);
  });
});

describe("reminder emails", () => {
  const appUrl = "https://evenly.test";
  const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

  // A direct link would lose the page for signed-out people: they'd land on the home page after signing in.
  it("link through sign-in, so signed-out people still reach the page", () => {
    const flat = `${appUrl}/sign-in?next=/groups/flat/balances`;
    const trip = `${appUrl}/sign-in?next=/groups/trip/balances`;
    const settings = `${appUrl}/sign-in?next=/settings`;

    const nudge = nudgeEmail({ senderName: "Asha", amount: "₹600", groupName: "Flat", groupId: "flat", appUrl });
    expect(hrefs(nudge.html)).toEqual([flat, settings]);
    expect(nudge.text.match(/https\S+/g)).toEqual([flat, settings]);

    const [{ lines }] = planFor([person("Asha", [group("flat", "INR", -60_000), group("trip", "INR", -10_000)])]);
    const weekly = weeklyEmail({ name: "Ben", lines, appUrl });
    expect(hrefs(weekly.html)).toEqual([flat, trip, settings]);
    expect(weekly.text.match(/https\S+/g)).toEqual([flat, trip, settings]);
  });
});

describe("isoWeekKey", () => {
  const IST = "Asia/Kolkata";

  it("names the ISO week, Monday to Sunday", () => {
    expect(isoWeekKey(new Date("2026-12-11T06:00:00Z"), IST)).toBe("2026-W50"); // Friday
    expect(isoWeekKey(new Date("2026-12-14T04:30:00Z"), IST)).toBe("2026-W51"); // Monday 10:00 IST
  });

  it("keeps the week's own year across New Year", () => {
    expect(isoWeekKey(new Date("2026-12-28T04:30:00Z"), IST)).toBe("2026-W53");
    expect(isoWeekKey(new Date("2027-01-01T04:30:00Z"), IST)).toBe("2026-W53");
    expect(isoWeekKey(new Date("2027-01-04T04:30:00Z"), IST)).toBe("2027-W01");
    expect(isoWeekKey(new Date("2024-12-30T04:30:00Z"), IST)).toBe("2025-W01");
  });

  it("counts the week in the given timezone", () => {
    // Sunday 20:00 in UTC is already Monday 01:30 in India.
    const moment = new Date("2026-12-27T20:00:00Z");
    expect(isoWeekKey(moment, "UTC")).toBe("2026-W52");
    expect(isoWeekKey(moment, IST)).toBe("2026-W53");
  });
});
