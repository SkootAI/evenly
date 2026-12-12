import "dotenv/config";
import { randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { fakerEN_IN as faker } from "@faker-js/faker";
import { ActivityType, MemberRole, Prisma, PrismaClient } from "@prisma/client";
import { Category, GroupKind, SplitMode } from "@/shared/enums";
import { allocate, computeSplit, type SplitInput } from "@/shared/split";
import { simplifyDebts } from "@/shared/debts";
import { nextMonthly } from "@/shared/recurrence";
import { nameFromEmail } from "@/shared/names";
import {
  CLUB_GROUPS,
  COUPLE_EMOJI,
  COUPLE_NAMES,
  DESCRIPTIONS,
  FEST_ITEMS,
  FLAT_EMOJI,
  FLAT_NAMES,
  FOREIGN_TRIPS,
  INDIA_TRIPS,
  INR_PER,
  RANGES,
  WORK_GROUPS,
} from "./seed/data";

const prisma = new PrismaClient();
faker.seed(42);

const DAY = 86_400_000;
const started = Date.now();
const NOW = new Date();
const TODAY = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate());
const START = Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth() - 18, NOW.getUTCDate());
/** Days are integer offsets from START; T is today. */
const T = Math.round((TODAY - START) / DAY);

// ── Random helpers (all from the seeded faker stream) ─────────────────

const int = (min: number, max: number) => faker.number.int({ min, max });
const chance = (p: number) => faker.number.float({ min: 0, max: 1 }) < p;
const pick = <X>(xs: readonly X[]) => faker.helpers.arrayElement(xs);
const sample = <X>(xs: readonly X[], n: number) => faker.helpers.arrayElements(xs, Math.min(n, xs.length));
const uuid = () => faker.string.uuid();

const dayDate = (d: number) => new Date(START + d * DAY);
const monthsBetween = (from: number, to: number) => {
  // First day of each month that starts within [from, to].
  const out: number[] = [];
  const a = dayDate(from);
  let m = Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), 1);
  if (m < START + from * DAY) m = Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 1);
  while (m <= START + to * DAY) {
    out.push(Math.round((m - START) / DAY));
    const d = new Date(m);
    m = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }
  return out;
};

/** A timestamp on that day, never in the future. */
function stamp(day: number): Date {
  const base = START + day * DAY + int(8 * 3600, 23 * 3600) * 1000;
  const latest = NOW.getTime() - 60_000;
  return new Date(base > latest ? Math.max(START + day * DAY, latest - int(60, 3 * 3600) * 1000) : base);
}

/** A realistic amount in minor units, from a rupee range converted to the currency. */
function money(minInr: number, maxInr: number, currency: string): number {
  const inr = int(minInr, maxInr);
  const value = inr / (INR_PER[currency] ?? 1);
  if (currency === "INR") return Math.max(1, chance(0.45) ? Math.round(value / 10) * 10 : Math.round(value)) * 100;
  if (currency === "THB") return Math.max(1, Math.round(value / 10) * 10) * 100;
  if (chance(0.3)) return Math.max(1, Math.round(value * 2) / 2) * 100;
  return Math.max(1, Math.round(value)) * 100;
}

const monthName = (d: number) => dayDate(d).toLocaleString("en-US", { month: "short", timeZone: "UTC" });

// ── Rows to insert ─────────────────────────────────────────────────────

const rows = {
  users: [] as Prisma.UserCreateManyInput[],
  groups: [] as Prisma.GroupCreateManyInput[],
  memberships: [] as Prisma.MembershipCreateManyInput[],
  rules: [] as Prisma.RecurringRuleCreateManyInput[],
  expenses: [] as Prisma.ExpenseCreateManyInput[],
  shares: [] as Prisma.ExpenseShareCreateManyInput[],
  settlements: [] as Prisma.SettlementCreateManyInput[],
  activity: [] as Prisma.ActivityEventCreateManyInput[],
};

class Group {
  id = uuid();
  nets = new Map<string, number>();
  constructor(
    public name: string,
    public emoji: string,
    public kind: GroupKind,
    public currency: string,
    public members: string[],
    public createdDay: number,
    owner = members[0],
  ) {
    const at = stamp(createdDay);
    rows.groups.push({
      id: this.id,
      name,
      emoji,
      kind,
      currency,
      inviteCode: faker.string.alphanumeric(12),
      createdById: owner,
      createdAt: at,
      updatedAt: at,
    });
    rows.activity.push({
      id: uuid(),
      groupId: this.id,
      actorId: owner,
      type: ActivityType.GROUP_CREATED,
      data: { description: name },
      createdAt: at,
    });
    for (const userId of members) {
      const joined = new Date(at.getTime() + (userId === owner ? 0 : int(60, 6 * 3600) * 1000));
      const joinedAt = joined > NOW ? at : joined;
      rows.memberships.push({
        id: uuid(),
        groupId: this.id,
        userId,
        role: userId === owner ? MemberRole.OWNER : MemberRole.MEMBER,
        joinedAt,
      });
      if (userId !== owner)
        rows.activity.push({
          id: uuid(),
          groupId: this.id,
          actorId: userId,
          type: ActivityType.MEMBER_JOINED,
          data: {},
          createdAt: joinedAt,
        });
    }
  }

  private bump(userId: string, delta: number) {
    this.nets.set(userId, (this.nets.get(userId) ?? 0) + delta);
  }

  expense(o: {
    day: number;
    description: string;
    category: Category;
    amountMinor: number;
    payer: string;
    people: string[];
    mode?: SplitMode;
    weights?: number[];
    ruleId?: string;
    notes?: string;
  }): SplitInput[] {
    const mode =
      o.mode ??
      (o.people.length < 2
        ? SplitMode.EQUAL
        : faker.helpers.weightedArrayElement([
            { weight: 80, value: SplitMode.EQUAL },
            { weight: 8, value: SplitMode.EXACT },
            { weight: 7, value: SplitMode.SHARES },
            { weight: 5, value: SplitMode.PERCENT },
          ]));
    let input: SplitInput[];
    if (mode === SplitMode.EQUAL) input = o.people.map((userId) => ({ userId }));
    else if (mode === SplitMode.SHARES) input = o.people.map((userId, i) => ({ userId, value: o.weights?.[i] ?? int(1, 3) }));
    else {
      const parts = allocate(
        mode === SplitMode.PERCENT ? 10_000 : o.amountMinor,
        o.people.map((_, i) => o.weights?.[i] ?? int(1, 4)),
      );
      input = o.people.map((userId, i) => ({ userId, value: parts[i] }));
    }
    const split = computeSplit(mode, o.amountMinor, input);
    if (!split.ok) throw new Error(`split failed (${mode}, ${o.amountMinor}, ${o.people.length}): ${split.error}`);

    const id = uuid();
    const at = stamp(o.day);
    rows.expenses.push({
      id,
      groupId: this.id,
      description: o.description,
      amountMinor: o.amountMinor,
      currency: this.currency,
      date: dayDate(o.day),
      category: o.category,
      notes: o.notes ?? null,
      splitMode: mode,
      paidById: o.payer,
      createdById: o.payer,
      recurringRuleId: o.ruleId ?? null,
      createdAt: at,
      updatedAt: at,
    });
    for (const s of split.shares) {
      rows.shares.push({ id: uuid(), expenseId: id, userId: s.userId, amountMinor: s.amountMinor, weight: s.weight });
      this.bump(s.userId, -s.amountMinor);
    }
    this.bump(o.payer, o.amountMinor);
    rows.activity.push({
      id: uuid(),
      groupId: this.id,
      actorId: o.payer,
      type: ActivityType.EXPENSE_ADDED,
      expenseId: id,
      data: { description: o.description, amountMinor: o.amountMinor, currency: this.currency },
      createdAt: at,
    });
    return input;
  }

  /** A random everyday expense of a category among `people`. */
  quick(day: number, category: Category, payer: string, people: string[], description = pick(DESCRIPTIONS[category])) {
    const [lo, hi] = RANGES[category];
    this.expense({ day, description, category, amountMinor: money(lo, hi, this.currency), payer, people });
  }

  pay(day: number, from: string, to: string, amountMinor: number) {
    if (amountMinor <= 0 || from === to) return;
    const id = uuid();
    const at = stamp(day);
    rows.settlements.push({
      id,
      groupId: this.id,
      fromUserId: from,
      toUserId: to,
      amountMinor,
      currency: this.currency,
      date: dayDate(day),
      createdById: from,
      createdAt: at,
    });
    this.bump(from, amountMinor);
    this.bump(to, -amountMinor);
    rows.activity.push({
      id: uuid(),
      groupId: this.id,
      actorId: from,
      type: ActivityType.SETTLEMENT_ADDED,
      settlementId: id,
      data: { amountMinor, currency: this.currency, fromUserId: from, otherUserId: to },
      createdAt: at,
    });
  }

  /** Pays off the simplified debts: each with probability `p`, some only partly. */
  settle(day: number, p = 1, partly = 0, skip?: (from: string, to: string) => boolean) {
    for (const t of simplifyDebts(this.nets)) {
      if (skip?.(t.from, t.to) || !chance(p)) continue;
      const amount = chance(partly) ? Math.floor((t.amountMinor * faker.number.float({ min: 0.3, max: 0.8 })) / 100) * 100 : t.amountMinor;
      this.pay(day, t.from, t.to, amount);
    }
  }
}

/** Returns a function to call with each day in order; it settles on the given days as they pass. */
function settler(g: Group, days: number[], odds: number, p: number, partly: number) {
  let i = 0;
  return (day: number) => {
    while (i < days.length && days[i] <= day) {
      if (chance(odds)) g.settle(days[i], p, partly);
      i++;
    }
  };
}

function weighted<X>(xs: X[], weights: number[]) {
  return faker.helpers.weightedArrayElement(xs.map((value, i) => ({ value, weight: weights[i] })));
}

// ── Users ─────────────────────────────────────────────────────────────

const TZS: [string, string, number][] = [
  ["Asia/Kolkata", "INR", 85],
  ["Asia/Dubai", "AED", 4],
  ["Asia/Singapore", "SGD", 4],
  ["Europe/London", "GBP", 4],
  ["America/New_York", "USD", 3],
];

/** Profile photos live in public/avatars/{female,male}/. Most people get one; the rest show initials. */
const PHOTOS = {
  female: photosIn("female"),
  male: photosIn("male"),
};

function photosIn(sex: "female" | "male"): string[] {
  try {
    return readdirSync(`public/avatars/${sex}`)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .sort()
      .map((f) => `/avatars/${sex}/${f}`);
  } catch {
    return [];
  }
}

function photo(sex: "female" | "male"): string | null {
  const withPhoto = chance(0.85);
  const index = int(0, 9_999);
  const list = PHOTOS[sex];
  return withPhoto && list.length ? list[index % list.length] : null;
}

function makeUsers(n: number): string[] {
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) {
    const sex = faker.person.sexType() === "female" ? "female" : "male";
    const first = faker.person.firstName(sex);
    const last = faker.person.lastName();
    const slug = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
    const [timezone, currency] = weighted(
      TZS,
      TZS.map((t) => t[2]),
    );
    const at = new Date(START - int(1, 400) * DAY);
    const id = uuid();
    rows.users.push({
      id,
      name: `${first} ${last}`,
      email: `${slug(first)}.${slug(last)}.${i}@example.com`,
      emailVerified: true,
      image: photo(sex),
      timezone,
      currency,
      createdAt: at,
      updatedAt: at,
    });
    ids.push(id);
  }
  return ids;
}

// ── Group generators ──────────────────────────────────────────────────

function flat(users: string[]) {
  const people = sample(users, int(3, 5));
  const from = int(0, 365);
  const ongoing = chance(0.75);
  const to = ongoing ? T : Math.min(T - 30, from + int(120, 400));
  if (to - from < 40) return;
  const g = new Group(pick(FLAT_NAMES), pick(FLAT_EMOJI), GroupKind.HOME, "INR", people, Math.max(0, from - int(0, 3)));
  const rentPayer = people[0];
  const rent = int(10, 32) * 1000 * people.length * 100;
  const roomWeights = people.map((_, i) => (i === 0 && chance(0.6) ? 2 : 1));
  const rentShares = chance(0.5);
  const wifiPayer = pick(people);
  const elecPayer = pick(people);
  const wifi = pick([999, 1179, 1499, 799]) * 100;
  const maid = chance(0.4) ? int(40, 90) * 100 * 100 : 0;

  let rentRule: string | undefined;
  let wifiRule: string | undefined;
  const rentInput: SplitInput[] = [];
  const wifiInput: SplitInput[] = [];
  if (ongoing && chance(0.45)) {
    rentRule = uuid();
    if (chance(0.5)) wifiRule = uuid();
  }

  let lastRent = -1;
  let lastWifi = -1;
  for (const m of monthsBetween(from, to)) {
    const rentDay = Math.min(to, m + int(0, 4));
    const input = g.expense({
      day: rentDay,
      description: "Rent",
      category: Category.RENT,
      amountMinor: rent,
      payer: rentPayer,
      people,
      mode: rentShares ? SplitMode.SHARES : SplitMode.EQUAL,
      weights: roomWeights,
      ruleId: rentRule,
    });
    if (!rentInput.length) rentInput.push(...input);
    lastRent = rentDay;
    if (m + 6 <= to) {
      const wi = g.expense({
        day: m + 6,
        description: "Wifi",
        category: Category.UTILITIES,
        amountMinor: wifi,
        payer: wifiPayer,
        people,
        mode: SplitMode.EQUAL,
        ruleId: wifiRule,
      });
      if (!wifiInput.length) wifiInput.push(...wi);
      lastWifi = m + 6;
    }
    if (m + 12 <= to)
      g.expense({
        day: m + 12,
        description: `Electricity – ${monthName(m)}`,
        category: Category.UTILITIES,
        amountMinor: money(1200, 5500, "INR"),
        payer: elecPayer,
        people,
        mode: SplitMode.EQUAL,
      });
    if (maid && m + 2 <= to)
      g.expense({
        day: m + 2,
        description: "Maid",
        category: Category.UTILITIES,
        amountMinor: maid,
        payer: rentPayer,
        people,
        mode: SplitMode.EQUAL,
      });
    for (let w = 0; w < 4; w++) {
      const d = m + 2 + w * 7 + int(0, 3);
      if (d <= to) g.quick(d, Category.GROCERIES, pick(people), people);
    }
    for (let k = int(0, 2); k > 0; k--) {
      const d = m + int(0, 27);
      if (d <= to)
        g.quick(
          d,
          pick([Category.FOOD, Category.FOOD, Category.SHOPPING, Category.FUN]),
          pick(people),
          sample(people, int(2, people.length)),
        );
    }
    const settleDay = m + 27;
    if (settleDay <= to && settleDay < T - 3 && chance(0.6)) g.settle(settleDay, 0.85, 0.2);
  }
  if (!ongoing) g.settle(to, 1, 0);

  for (const [ruleId, input, last, desc, amount, payer, mode] of [
    [rentRule, rentInput, lastRent, "Rent", rent, rentPayer, rentShares ? SplitMode.SHARES : SplitMode.EQUAL],
    [wifiRule, wifiInput, lastWifi, "Wifi", wifi, wifiPayer, SplitMode.EQUAL],
  ] as const) {
    if (!ruleId || last < 0) continue;
    const lastDate = dayDate(last);
    rows.rules.push({
      id: ruleId,
      groupId: g.id,
      description: desc,
      amountMinor: amount,
      category: desc === "Rent" ? Category.RENT : Category.UTILITIES,
      splitMode: mode,
      shares: input as unknown as Prisma.InputJsonArray,
      paidById: payer,
      dayOfMonth: lastDate.getUTCDate(),
      nextRunOn: nextMonthly(lastDate, lastDate.getUTCDate()),
      active: true,
      createdById: payer,
      createdAt: stamp(from),
    });
  }
}

function trip(users: string[]) {
  const people = sample(users, int(4, 10));
  const days = int(3, 14);
  const from = int(0, T - 3);
  const to = Math.min(T, from + days - 1);
  const foreign = chance(0.3);
  const [name, emoji, currency] = foreign ? pick(FOREIGN_TRIPS) : [...pick(INDIA_TRIPS), "INR"];
  const year = dayDate(from).getUTCFullYear() % 100;
  const g = new Group(chance(0.4) ? `${name} '${year}` : name, emoji, GroupKind.TRIP, currency, people, Math.max(0, from - int(3, 20)));
  const bigSpenders = sample(people, 2);
  g.quick(Math.max(0, from - int(2, 15)), Category.TRAVEL, bigSpenders[0], people);
  if (chance(0.5)) g.quick(from, Category.TRAVEL, pick(people), people);
  g.quick(from, Category.STAYS, bigSpenders[1], people);
  if (days > 6 && chance(0.6)) g.quick(from + int(3, days - 1), Category.STAYS, pick(people), people);
  for (let d = from; d <= to; d++) {
    for (let k = int(1, 3); k > 0; k--)
      g.quick(
        d,
        Category.FOOD,
        chance(0.5) ? pick(bigSpenders) : pick(people),
        chance(0.7) ? people : sample(people, int(2, people.length)),
      );
    for (let k = int(0, 2); k > 0; k--) g.quick(d, Category.TRANSPORT, pick(people), sample(people, int(2, people.length)));
    if (chance(0.4)) g.quick(d, pick([Category.FUN, Category.FUN, Category.SHOPPING]), pick(people), sample(people, int(2, people.length)));
  }
  if (to < T - 3) {
    if (chance(0.75)) g.settle(Math.min(T, to + int(1, 20)), 1, 0);
    else if (chance(0.6)) g.settle(Math.min(T, to + int(2, 30)), 0.6, 0.3);
  }
}

function couple(users: string[]) {
  const people = sample(users, 2);
  const from = int(0, T - 60);
  const to = chance(0.8) ? T : Math.min(T, from + int(60, 400));
  const g = new Group(pick(COUPLE_NAMES), pick(COUPLE_EMOJI), GroupKind.COUPLE, "INR", people, from);
  for (const m of monthsBetween(from, to)) {
    for (let k = int(3, 5); k > 0; k--) {
      const d = m + int(0, 27);
      if (d <= to)
        g.quick(
          d,
          pick([Category.FOOD, Category.FOOD, Category.GROCERIES, Category.FUN, Category.SHOPPING, Category.TRANSPORT]),
          pick(people),
          people,
        );
    }
    if (m + 28 <= to && m + 28 < T - 3 && chance(0.4)) g.settle(m + 28, 1, 0.3);
  }
}

function work(users: string[]) {
  const people = sample(users, int(6, 20));
  const from = int(0, T - 30);
  const to = chance(0.7) ? T : Math.min(T, from + int(60, 360));
  const [name, emoji] = pick(WORK_GROUPS);
  const g = new Group(name, emoji, GroupKind.WORK, "INR", people, from);
  const settleOn = settler(g, monthsBetween(from, Math.min(to, T - 5)), 0.4, 0.8, 0.2);
  for (let d = from; d <= to; d += int(5, 9)) {
    settleOn(d);
    g.quick(
      d,
      Category.FOOD,
      pick(people.slice(0, 4)),
      sample(people, int(3, Math.min(8, people.length))),
      pick(["Team lunch", "Lunch", "Biryani lunch", "Pizza Friday", "Chai & snacks"]),
    );
    if (chance(0.15))
      g.quick(d, Category.FUN, pick(people), sample(people, int(4, people.length)), pick(["Friday drinks", "Bowling", "Team dinner"]));
    if (chance(0.05))
      g.quick(d, Category.GIFTS, pick(people), sample(people, int(5, people.length)), pick(["Birthday cake", "Farewell gift"]));
  }
}

function club(users: string[]) {
  const people = sample(users, int(15, 50));
  const from = int(0, T - 90);
  const to = Math.min(T, from + int(90, 360));
  const [name, emoji, items] = pick(CLUB_GROUPS);
  const g = new Group(name, emoji, GroupKind.OTHER, "INR", people, from);
  const settleOn = settler(g, monthsBetween(from, Math.min(to, T - 5)), 0.35, 0.7, 0.2);
  for (let d = from; d <= to; d += 7) {
    settleOn(d);
    g.expense({
      day: d,
      description: items[0],
      category: Category.FUN,
      amountMinor: money(1500, 6000, "INR"),
      payer: pick(people.slice(0, 5)),
      people: sample(people, int(6, 18)),
    });
    if (chance(0.3))
      g.expense({
        day: d,
        description: pick(items),
        category: Category.OTHER,
        amountMinor: money(200, 2500, "INR"),
        payer: pick(people),
        people: sample(people, int(4, 12)),
      });
  }
}

function fest(users: string[], me: string[]) {
  const people = [...me, ...sample(users, 300 - me.length)];
  const core = people.slice(me.length, me.length + 30);
  const from = T - 120;
  const g = new Group("Fest crew 2026", "🎉", GroupKind.OTHER, "INR", people, from - 5, core[0]);
  for (let d = from; d <= T; d++) {
    const n = d > T - 20 ? int(160, 220) : int(110, 150);
    for (let k = 0; k < n; k++) {
      const [desc, lo, hi] = pick(FEST_ITEMS);
      const payer = chance(0.7) ? pick(core) : pick(people);
      const crew = chance(0.6) ? sample(core, int(2, 12)) : sample(people, int(2, 15));
      if (!crew.includes(payer) && chance(0.85)) crew[0] = payer;
      const category = /Snacks|Lunch|Tea|dinner/i.test(desc) ? Category.FOOD : /Cab|Auto/.test(desc) ? Category.TRANSPORT : Category.OTHER;
      g.expense({ day: d, description: desc, category, amountMinor: money(lo, hi, "INR"), payer, people: [...new Set(crew)] });
    }
    if ((d - from) % 7 === 6 && d < T - 2) g.settle(d, 0.35, 0.3);
  }
  return { g, core };
}

// ── The person signing in ─────────────────────────────────────────────

/**
 * The accounts that get groups and history: emails passed on the command line, or else everyone who
 * has signed in (anyone outside the sample and test domains).
 */
async function meUsers(): Promise<string[]> {
  const emails = process.argv
    .slice(2)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!emails.length) {
    const signedUp = await prisma.user.findMany({
      where: { NOT: [{ email: { endsWith: "@example.com" } }, { email: { endsWith: "@example.test" } }] },
      orderBy: { createdAt: "asc" },
      select: { id: true },
    });
    return signedUp.map((u) => u.id);
  }
  const ids: string[] = [];
  for (const email of emails) {
    const user = await prisma.user.upsert({
      where: { email },
      update: { emailVerified: true },
      create: { id: randomUUID(), email, name: nameFromEmail(email), emailVerified: true },
    });
    ids.push(user.id);
  }
  return ids;
}

function persona(me: string[], users: string[], festGroup: Group, festCore: string[]) {
  const [m] = me;
  const others = (n: number) => sample(users, n);

  // Current flat: 18 months of history, only this month open.
  const [r, p, k] = others(3);
  const flatPeople = [...me, r, p, k];
  const home = new Group("Indiranagar flat", "🏠", GroupKind.HOME, "INR", flatPeople, 0, m);
  const rentRule = uuid();
  const wifiRule = uuid();
  const weights = flatPeople.map((u) => (u === r ? 2 : 1));
  let rentInput: SplitInput[] = [];
  let wifiInput: SplitInput[] = [];
  let lastRent = 0;
  let lastWifi = 0;
  const months = monthsBetween(1, T);
  for (const [i, mo] of months.entries()) {
    rentInput = home.expense({
      day: mo,
      description: "Rent",
      category: Category.RENT,
      amountMinor: 78_000_00,
      payer: r,
      people: flatPeople,
      mode: SplitMode.SHARES,
      weights,
      ruleId: rentRule,
    });
    lastRent = mo;
    if (mo + 4 <= T) {
      wifiInput = home.expense({
        day: mo + 4,
        description: "Wifi",
        category: Category.UTILITIES,
        amountMinor: 1179_00,
        payer: m,
        people: flatPeople,
        mode: SplitMode.EQUAL,
        ruleId: wifiRule,
      });
      lastWifi = mo + 4;
    }
    if (mo + 2 <= T)
      home.expense({
        day: mo + 2,
        description: "Maid",
        category: Category.UTILITIES,
        amountMinor: 6000_00,
        payer: p,
        people: flatPeople,
        mode: SplitMode.EQUAL,
      });
    for (let w = 0; w < 3; w++) {
      const d = mo + 5 + w * 8 + int(0, 3);
      if (d < T - 1) home.quick(d, Category.GROCERIES, pick(flatPeople), flatPeople);
    }
    if (mo + 14 < T - 1)
      home.quick(mo + 14, Category.FOOD, pick(flatPeople), sample(flatPeople, 3), pick(["Biryani night", "Pizza", "Movie night snacks"]));
    const isLast = i === months.length - 1;
    if (!isLast && mo + 27 < T) home.settle(mo + 27, 1, 0);
  }
  home.expense({
    day: T - 1,
    description: `Electricity – ${monthName(T)}`,
    category: Category.UTILITIES,
    amountMinor: 3840_00,
    payer: k,
    people: flatPeople,
    mode: SplitMode.EQUAL,
  });
  home.expense({
    day: T,
    description: "Blinkit groceries",
    category: Category.GROCERIES,
    amountMinor: 2340_00,
    payer: m,
    people: flatPeople,
    mode: SplitMode.EQUAL,
  });
  for (const [id, input, last, desc, amount, payer, mode, cat] of [
    [rentRule, rentInput, lastRent, "Rent", 78_000_00, r, SplitMode.SHARES, Category.RENT],
    [wifiRule, wifiInput, lastWifi, "Wifi", 1179_00, m, SplitMode.EQUAL, Category.UTILITIES],
  ] as const) {
    const lastDate = dayDate(last);
    rows.rules.push({
      id,
      groupId: home.id,
      description: desc,
      amountMinor: amount,
      category: cat,
      splitMode: mode,
      shares: input as unknown as Prisma.InputJsonArray,
      paidById: payer,
      dayOfMonth: lastDate.getUTCDate(),
      nextRunOn: nextMonthly(lastDate, lastDate.getUTCDate()),
      active: true,
      createdById: m,
      createdAt: stamp(0),
    });
  }

  // Past flat: everyone square.
  const oldPeople = [...me, ...others(3)];
  const old = new Group("Koramangala flat", "🛋️", GroupKind.HOME, "INR", oldPeople, 0, oldPeople[me.length]);
  for (const mo of monthsBetween(0, 200)) {
    old.expense({
      day: mo,
      description: "Rent",
      category: Category.RENT,
      amountMinor: 52_000_00,
      payer: oldPeople[me.length],
      people: oldPeople,
      mode: SplitMode.EQUAL,
    });
    old.quick(mo + 6, Category.GROCERIES, pick(oldPeople), oldPeople);
    old.quick(mo + 15, Category.UTILITIES, pick(oldPeople), oldPeople, `Electricity – ${monthName(mo)}`);
    if (mo + 27 <= 210) old.settle(mo + 27, 1, 0);
  }
  old.settle(212, 1, 0);

  // Goa: happening now, nothing settled yet. You paid for the villa.
  const goaPeople = [...me, ...others(5)];
  const goa = new Group("Goa, Dec", "🏖️", GroupKind.TRIP, "INR", goaPeople, T - 20, m);
  goa.expense({
    day: T - 18,
    description: "Flights",
    category: Category.TRAVEL,
    amountMinor: 68_400_00,
    payer: goaPeople[me.length],
    people: goaPeople,
    mode: SplitMode.EQUAL,
  });
  goa.expense({
    day: T - 3,
    description: "Villa in Assagao",
    category: Category.STAYS,
    amountMinor: 48_000_00,
    payer: m,
    people: goaPeople,
    mode: SplitMode.EQUAL,
  });
  goa.expense({
    day: T - 3,
    description: "Scooter rental",
    category: Category.TRANSPORT,
    amountMinor: 3_600_00,
    payer: goaPeople[me.length + 1],
    people: goaPeople,
    mode: SplitMode.EQUAL,
  });
  for (let d = T - 3; d <= T; d++) {
    goa.quick(
      d,
      Category.FOOD,
      pick(goaPeople),
      goaPeople,
      pick(["Dinner at Thalassa", "Breakfast", "Beach shack lunch", "Drinks at Tito's", "Seafood dinner"]),
    );
    if (d < T) goa.quick(d, Category.FUN, pick(goaPeople), sample(goaPeople, 4), pick(["Parasailing", "Club entry", "Boat tour"]));
  }
  goa.expense({
    day: T,
    description: "Fish thali lunch",
    category: Category.FOOD,
    amountMinor: 2_940_00,
    payer: m,
    people: goaPeople,
    mode: SplitMode.EQUAL,
  });

  // Bangkok in baht: everyone settled except what you still owe.
  const bkkPeople = [...me, ...others(4)];
  const host = bkkPeople[me.length];
  const bkk = new Group("Bangkok", "🛺", GroupKind.TRIP, "THB", bkkPeople, T - 160, host);
  bkk.expense({
    day: T - 150,
    description: "Hotel in Sukhumvit",
    category: Category.STAYS,
    amountMinor: 24_000_00,
    payer: host,
    people: bkkPeople,
    mode: SplitMode.EQUAL,
  });
  for (let d = T - 150; d < T - 145; d++) {
    bkk.quick(
      d,
      Category.FOOD,
      pick(bkkPeople.slice(me.length)),
      bkkPeople,
      pick(["Street food", "Rooftop drinks", "Pad thai dinner", "Breakfast"]),
    );
    bkk.quick(d, Category.TRANSPORT, pick(bkkPeople.slice(me.length)), sample(bkkPeople, 3), pick(["Tuk tuk", "Grab", "BTS cards"]));
  }
  bkk.expense({
    day: T - 147,
    description: "Massage",
    category: Category.FUN,
    amountMinor: 1_800_00,
    payer: m,
    people: bkkPeople,
    mode: SplitMode.EQUAL,
  });
  bkk.settle(T - 140, 1, 0, (from, to) => me.includes(from) || me.includes(to));

  // Coorg: done and settled.
  const coorgPeople = [...me, ...others(4)];
  const coorg = new Group("Coorg weekend", "⛰️", GroupKind.TRIP, "INR", coorgPeople, T - 100, coorgPeople[me.length]);
  coorg.expense({
    day: T - 92,
    description: "Homestay",
    category: Category.STAYS,
    amountMinor: 18_500_00,
    payer: coorgPeople[me.length],
    people: coorgPeople,
    mode: SplitMode.EQUAL,
  });
  for (let d = T - 92; d <= T - 90; d++) coorg.quick(d, Category.FOOD, pick(coorgPeople), coorgPeople);
  coorg.quick(T - 92, Category.TRANSPORT, m, coorgPeople, "Petrol");
  coorg.settle(T - 85, 1, 0);

  // Two of you.
  const partner = others(1)[0];
  const duo = new Group("Weekend plans", "💛", GroupKind.COUPLE, "INR", [...me, partner], T - 300, m);
  for (const mo of monthsBetween(T - 300, T)) {
    for (let k = 0; k < 3; k++) {
      const d = mo + int(0, 25);
      if (d <= T) duo.quick(d, pick([Category.FOOD, Category.FUN, Category.SHOPPING]), pick([m, partner]), [...me, partner]);
    }
    if (mo + 28 < T - 10) duo.settle(mo + 28, 1, 0);
  }
  duo.expense({
    day: T - 1,
    description: "Movie tickets",
    category: Category.FUN,
    amountMinor: 840_00,
    payer: partner,
    people: [...me, partner],
    mode: SplitMode.EQUAL,
  });

  // Work lunches: small open balances.
  const team = [...me, ...others(9)];
  const lunch = new Group("Lunch at work", "🍱", GroupKind.WORK, "INR", team, T - 180, m);
  const settleLunch = settler(
    lunch,
    monthsBetween(T - 180, T - 20).map((mo) => mo + 3),
    1,
    1,
    0.2,
  );
  for (let d = T - 180; d <= T; d += int(2, 5)) {
    settleLunch(d);
    const crew = [...new Set([m, ...sample(team, int(3, 6))])];
    lunch.expense({
      day: d,
      description: pick(["Team lunch", "Biryani lunch", "Pizza Friday", "Chai & snacks", "Thali lunch"]),
      category: Category.FOOD,
      amountMinor: money(600, 3600, "INR"),
      payer: pick(crew),
      people: crew,
    });
  }

  // The fest: a few things with you in them.
  festGroup.expense({
    day: T - 9,
    description: "Posters printing",
    category: Category.OTHER,
    amountMinor: 3_600_00,
    payer: m,
    people: [m, ...sample(festCore, 7)],
    mode: SplitMode.EQUAL,
  });
  festGroup.expense({
    day: T - 4,
    description: "Snacks for volunteers",
    category: Category.FOOD,
    amountMinor: 1_850_00,
    payer: festCore[1],
    people: [m, ...sample(festCore, 9)],
    mode: SplitMode.EQUAL,
  });
  festGroup.expense({
    day: T - 1,
    description: "Cab",
    category: Category.TRANSPORT,
    amountMinor: 460_00,
    payer: festCore[2],
    people: [m, festCore[2]],
    mode: SplitMode.EQUAL,
  });
}

// ── Insert ────────────────────────────────────────────────────────────

async function insert<R>(label: string, data: R[], write: (batch: R[]) => Promise<unknown>, size = 5000) {
  for (let i = 0; i < data.length; i += size) {
    await write(data.slice(i, i + size));
    const done = Math.min(i + size, data.length);
    if (done === data.length || (i / size) % 5 === 4) console.log(`  ${label} ${done}/${data.length}`);
  }
}

async function main() {
  console.log("Seeding Evenly…");
  await prisma.$executeRawUnsafe(
    `TRUNCATE activity_event, expense_share, expense, settlement, recurring_rule, membership, email_send, "group"`,
  );
  const removed = await prisma.user.deleteMany({ where: { email: { endsWith: "@example.com" } } });
  console.log(`  cleared (${removed.count} sample users removed)`);

  const me = await meUsers();
  const users = makeUsers(5000);
  const { g: festGroup, core } = fest(users, me);
  for (let i = 0; i < 350; i++) flat(users);
  for (let i = 0; i < 500; i++) trip(users);
  for (let i = 0; i < 150; i++) couple(users);
  for (let i = 0; i < 150; i++) work(users);
  for (let i = 0; i < 45; i++) club(users);
  if (me.length) persona(me, users, festGroup, core);
  else console.log("  Nobody has signed in yet, so no account got history. Sign in, then run this again.");
  console.log(`  generated in ${((Date.now() - started) / 1000).toFixed(1)}s`);

  await insert("users", rows.users, (b) => prisma.user.createMany({ data: b }));
  await insert("groups", rows.groups, (b) => prisma.group.createMany({ data: b }));
  await insert("memberships", rows.memberships, (b) => prisma.membership.createMany({ data: b }));
  await insert("recurring", rows.rules, (b) => prisma.recurringRule.createMany({ data: b }));
  await insert("expenses", rows.expenses, (b) => prisma.expense.createMany({ data: b }), 4000);
  await insert("shares", rows.shares, (b) => prisma.expenseShare.createMany({ data: b }), 10000);
  await insert("settlements", rows.settlements, (b) => prisma.settlement.createMany({ data: b }));
  await insert("activity", rows.activity, (b) => prisma.activityEvent.createMany({ data: b }), 6000);

  // Every group's balances must add up to zero.
  const check = await prisma.$queryRaw<{ groupId: string; net: bigint }[]>`
    SELECT "groupId", SUM(delta)::bigint AS net FROM (
      SELECT "groupId", "amountMinor"::bigint AS delta FROM expense
      UNION ALL SELECT e."groupId", -s."amountMinor"::bigint FROM expense_share s JOIN expense e ON e.id = s."expenseId"
      UNION ALL SELECT "groupId", "amountMinor"::bigint FROM settlement
      UNION ALL SELECT "groupId", -"amountMinor"::bigint FROM settlement
    ) x GROUP BY "groupId" HAVING SUM(delta) <> 0`;
  if (check.length) throw new Error(`${check.length} groups don't balance, e.g. ${check[0].groupId}`);

  console.table({
    users: rows.users.length + me.length,
    groups: rows.groups.length,
    memberships: rows.memberships.length,
    expenses: rows.expenses.length,
    shares: rows.shares.length,
    settlements: rows.settlements.length,
    recurring: rows.rules.length,
    activity: rows.activity.length,
  });
  console.log(`Balances check OK. Done in ${((Date.now() - started) / 1000).toFixed(1)}s.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
