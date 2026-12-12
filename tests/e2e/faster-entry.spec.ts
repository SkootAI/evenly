import { expect, test, type Browser, type Page } from "@playwright/test";
import type { ExpenseSuggestionDTO } from "../../src/shared/contracts";
import { stateFile } from "./global-setup";

// Small helpers like the ones in flows.spec.ts; Playwright doesn't let one spec import another.
async function api(browser: Browser, who: "asha" | "ben") {
  return (await browser.newContext({ storageState: stateFile(who) })).request;
}

async function as(browser: Browser, who: "asha" | "ben", isMobile: boolean) {
  const context = await browser.newContext({
    storageState: stateFile(who),
    ...(isMobile ? { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true } : {}),
  });
  return context.newPage();
}

async function createGroup(page: Page, name: string, kind?: RegExp) {
  await page.goto("/groups");
  await page
    .getByRole("button", { name: /New group/ })
    .first()
    .click();
  await page.getByLabel("Group name").fill(name);
  if (kind) await page.getByRole("button", { name: kind }).click();
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return page.url().split("/groups/")[1];
}

/** Asha's group with Ben in it. */
async function flatWithBen(browser: Browser, isMobile: boolean) {
  const asha = await as(browser, "asha", isMobile);
  const name = `Flat ${Date.now()}`;
  const groupId = await createGroup(asha, name);
  await benJoins(browser, asha, groupId, name, isMobile);
  return { asha, groupId };
}

async function benJoins(browser: Browser, asha: Page, groupId: string, name: string, isMobile: boolean) {
  const ben = await as(browser, "ben", isMobile);
  await asha.goto(`/groups/${groupId}/settings`);
  const code = (await asha.getByText("/join/").textContent())!.split("/join/")[1].trim();
  await ben.goto(`/join/${code}`);
  await ben.getByRole("button", { name: "Join group" }).click();
  // The join page shows the name too; landing on the group's page means he's in.
  await expect(ben).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(ben.getByRole("heading", { name })).toBeVisible();
}

/** The members' ids, and a way to add expenses to the group without the form. */
async function viaApi(browser: Browser, groupId: string) {
  const request = await api(browser, "asha");
  const people = (await (await request.get(`/api/groups/${groupId}/members`)).json()) as { id: string; name: string }[];
  const idOf = (name: string) => people.find((p) => p.name === name)!.id;
  const add = async (expense: { description: string; amountMinor: number; paidById: string; splitMode?: string; people: object[] }) => {
    const data = { date: "2026-01-15", category: "OTHER", splitMode: "EQUAL", ...expense };
    expect((await request.post(`/api/groups/${groupId}/expenses`, { data })).status()).toBe(201);
  };
  return { request, idOf, add };
}

async function newExpense(page: Page, groupId: string, isMobile: boolean) {
  await page.goto(`/groups/${groupId}`);
  await page
    .getByRole("button", { name: isMobile ? "New expense" : "Expense" })
    .last()
    .click();
  await expect(page.getByLabel("Amount")).toBeFocused();
}

/** Ben's toggle in the split list; the payer picker also lists him, without aria-pressed. */
const benInSplit = (page: Page) => page.locator("button[aria-pressed]", { hasText: "Ben Thomas" });

/** The open New expense sheet (a dialog on desktop, a bottom sheet on phones); the page behind it can show the same words. */
const sheet = (page: Page) => page.getByRole("dialog", { name: "New expense" });

test("a usual chip fills description, category and people; you type the amount", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);

  // Asha pays 1,200 for both of them.
  await newExpense(asha, groupId, isMobile);
  await asha.getByLabel("Amount").fill("1200");
  await asha.getByLabel("Description").fill("Groceries");
  await expect(sheet(asha).getByText("2 people")).toBeVisible();
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByRole("button", { name: /Groceries.*You paid ₹1,200/ })).toBeVisible();

  // Next time Groceries is a usual chip, and the starter chips have gone.
  await newExpense(asha, groupId, isMobile);
  const usual = asha.getByRole("group", { name: "Usual" });
  await expect(usual.getByRole("button", { name: "Groceries" })).toBeVisible();
  await expect(usual.getByRole("button", { name: "Rent" })).toHaveCount(0);

  // Leave Ben out; tapping the chip brings him back with the description and category.
  await benInSplit(asha).click();
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "false");
  await usual.getByRole("button", { name: "Groceries" }).click();
  await expect(asha.getByLabel("Description")).toHaveValue("Groceries");
  await expect(asha.getByRole("button", { name: "Category: Groceries" })).toBeVisible();
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "true");
  await expect(asha.getByLabel("Amount")).toBeFocused();

  await asha.getByLabel("Amount").fill("900");
  await expect(sheet(asha).getByText("2 people")).toBeVisible();
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByRole("button", { name: /Groceries.*You paid ₹900.*you lent.*₹450/ })).toBeVisible();
});

test("typing a few letters offers this group's past expenses", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  await newExpense(asha, groupId, isMobile);
  await asha.getByLabel("Amount").fill("1200");
  await asha.getByLabel("Description").fill("Groceries");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByRole("button", { name: /Groceries.*You paid ₹1,200/ })).toBeVisible();

  await newExpense(asha, groupId, isMobile);
  await benInSplit(asha).click();
  const description = asha.getByLabel("Description");
  await description.fill("gro");
  await asha.getByRole("option", { name: "Groceries" }).click();
  await expect(asha.getByRole("option")).toHaveCount(0);
  await expect(description).toHaveValue("Groceries");
  await expect(asha.getByRole("button", { name: "Category: Groceries" })).toBeVisible();
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "true");

  if (!isMobile) {
    // Keyboard: Escape closes only the list; Enter takes the option you moved to.
    await description.fill("gr");
    await expect(asha.getByRole("option", { name: "Groceries" })).toBeVisible();
    await asha.keyboard.press("Escape");
    await expect(asha.getByRole("option")).toHaveCount(0);
    await expect(sheet(asha)).toBeVisible();
    await description.fill("groc");
    await asha.keyboard.press("ArrowDown");
    await asha.keyboard.press("Enter");
    await expect(description).toHaveValue("Groceries");
  }
});

test("an empty description saves under the category's name", async ({ browser, isMobile }) => {
  const asha = await as(browser, "asha", isMobile);
  const groupId = await createGroup(asha, `Rides ${Date.now()}`);
  await newExpense(asha, groupId, isMobile);
  await asha.getByLabel("Amount").fill("340");
  await asha.getByRole("button", { name: "Category: Other" }).click();
  await asha.getByRole("button", { name: "Transport", exact: true }).click();
  await expect(asha.getByLabel("Description")).toHaveValue("");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByRole("button", { name: /Transport.*You paid ₹340/ })).toBeVisible();
});

test("the people from last time are preselected, and the payer is you again", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);

  // Ben paid for a dinner that was only Asha's.
  await newExpense(asha, groupId, isMobile);
  await asha.getByLabel("Amount").fill("500");
  await asha.getByLabel("Description").fill("Dinner");
  await asha.getByRole("button", { name: /Paid by/ }).click();
  await asha
    .locator('[data-slot="popover-content"]')
    .getByRole("button", { name: /Ben Thomas/ })
    .click();
  await asha.keyboard.press("Escape");
  await expect(asha.getByRole("button", { name: /Paid by Ben/ })).toBeVisible();
  await benInSplit(asha).click();
  await expect(sheet(asha).getByText("1 person")).toBeVisible();
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByRole("button", { name: /Dinner.*Ben paid ₹500/ })).toBeVisible();

  // Next time: just Asha is in it, and she's the payer.
  await newExpense(asha, groupId, isMobile);
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "false");
  await expect(asha.getByRole("button", { name: /Paid by you/ })).toBeVisible();
  await asha.getByLabel("Amount").fill("100");
  await expect(sheet(asha).getByText("1 person")).toBeVisible();
});

test("a new trip offers starter chips that set only description and category", async ({ browser, isMobile }) => {
  const asha = await as(browser, "asha", isMobile);
  const groupId = await createGroup(asha, `Goa ${Date.now()}`, /Trip$/);
  await newExpense(asha, groupId, isMobile);
  const usual = asha.getByRole("group", { name: "Usual" });
  await expect(usual.getByRole("button")).toHaveText(["Food", "Cab", "Stay", "Tickets", "Drinks"]);
  await usual.getByRole("button", { name: "Cab" }).click();
  await expect(asha.getByLabel("Description")).toHaveValue("Cab");
  await expect(asha.getByRole("button", { name: "Category: Transport" })).toBeVisible();
  await expect(asha.getByLabel("Amount")).toHaveValue("");
  await expect(asha.getByRole("button", { name: /Paid by you/ })).toBeVisible();
});

test("suggestions API: members only, starters at first, never deleted expenses", async ({ browser, isMobile }) => {
  test.skip(isMobile, "API check; once is enough");
  const asha = await api(browser, "asha");
  const ben = await api(browser, "ben");

  const created = await asha.post("/api/groups", {
    data: { name: `Goa ${Date.now()}`, emoji: "🏖️", kind: "TRIP", currency: "INR" },
  });
  expect(created.status()).toBe(201);
  const { id: groupId } = (await created.json()) as { id: string };
  const path = `/api/groups/${groupId}/suggestions`;
  const descriptions = async () => ((await (await asha.get(path)).json()) as ExpenseSuggestionDTO[]).map((s) => s.description);

  // A trip with no expenses yet gets the trip starters.
  expect(await descriptions()).toEqual(["Food", "Cab", "Stay", "Tickets", "Drinks"]);

  // Not a member: the group doesn't exist for you. Signed out: sign in first.
  expect((await ben.get(path)).status()).toBe(404);
  expect((await (await browser.newContext()).request.get(path)).status()).toBe(401);

  // A deleted expense is never suggested, and the group's own history replaces the starters.
  const [me] = (await (await asha.get(`/api/groups/${groupId}/members`)).json()) as { id: string }[];
  const add = async (description: string) => {
    const res = await asha.post(`/api/groups/${groupId}/expenses`, {
      data: {
        description,
        amountMinor: 50_000,
        date: "2026-01-01",
        category: "FOOD",
        paidById: me.id,
        splitMode: "EQUAL",
        people: [{ userId: me.id }],
      },
    });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  await add("Beach shack");
  const deleted = await add("Scuba deposit");
  expect((await asha.delete(`/api/expenses/${deleted}`)).status()).toBe(200);
  expect(await descriptions()).toEqual(["Beach shack"]);
});

test("Add again copies an expense, dated today, with its amount ready to retype", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const panel = sheet(asha);
  const popover = asha.locator("[data-slot=popover-content]");

  // Ben paid 600 for a night out: Asha 1 share, Ben 2. Back-dated, with a note.
  await newExpense(asha, groupId, isMobile);
  const today = await panel.getByLabel("Date").inputValue();
  await asha.getByLabel("Amount").fill("600");
  await asha.getByLabel("Description").fill("Saturday plan");
  await panel.getByRole("button", { name: /^Category:/ }).click();
  await popover.getByRole("button", { name: "Fun", exact: true }).click();
  await asha.keyboard.press("Escape");
  await panel.getByRole("button", { name: /Paid by/ }).click();
  await popover.getByRole("button", { name: /Ben Thomas/ }).click();
  await asha.keyboard.press("Escape");
  await panel.getByRole("button", { name: "Shares", exact: true }).click();
  await panel.getByRole("button", { name: "More shares for Ben Thomas" }).click();
  await panel.getByLabel("Date").fill("2026-01-15");
  await panel.getByPlaceholder("Note").fill("Bring snacks");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(panel).toHaveCount(0);

  await asha.getByText("Saturday plan").click();
  await asha.getByRole("button", { name: "Add again" }).click();

  // Everything comes back but the date and the note; the amount is selected.
  const amount = panel.getByLabel("Amount", { exact: true });
  await expect(amount).toHaveValue("600");
  await expect(amount).toBeFocused();
  expect(await amount.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd])).toEqual([0, 3]);
  await expect(panel.getByLabel("Description")).toHaveValue("Saturday plan");
  await expect(panel.getByRole("button", { name: "Category: Fun" })).toBeVisible();
  await expect(panel.getByRole("button", { name: /Paid by Ben/ })).toBeVisible();
  await expect(panel.getByRole("listitem").filter({ hasText: "Ben Thomas" })).toContainText("₹400");
  await expect(panel.getByLabel("Date")).toHaveValue(today);
  await expect(panel.getByPlaceholder("Note")).toHaveValue("");
  await expect(panel.getByRole("group", { name: "Usual" })).toHaveCount(0);

  // Typing replaces the amount; the shares carry over to the new total.
  await asha.keyboard.type("750");
  await expect(panel.getByRole("listitem").filter({ hasText: "Ben Thomas" })).toContainText("₹500");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(panel).toHaveCount(0);
  await expect(asha.getByRole("button", { name: /Saturday plan/ })).toHaveCount(2);
  await expect(asha.getByRole("button", { name: /Saturday plan.*₹750/ })).toBeVisible();
});

test("Add again leaves out someone who has since left, and you pay instead", async ({ browser, isMobile }) => {
  test.skip(isMobile, "Set up through the API; once is enough");
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const ashaApi = await api(browser, "asha");
  const benApi = await api(browser, "ben");
  const people = (await (await ashaApi.get(`/api/groups/${groupId}/members`)).json()) as { id: string; name: string }[];
  const ashaId = people.find((p) => p.name === "Asha Rao")!.id;
  const benId = people.find((p) => p.name === "Ben Thomas")!.id;

  // Each pays 600 split between both, so Ben owes nothing and can leave.
  const split = (description: string, paidById: string) => ({
    description,
    amountMinor: 60000,
    date: "2026-01-15",
    category: "TRANSPORT",
    paidById,
    splitMode: "EQUAL",
    people: [{ userId: ashaId }, { userId: benId }],
  });
  expect((await ashaApi.post(`/api/groups/${groupId}/expenses`, { data: split("Fuel", ashaId) })).status()).toBe(201);
  expect((await benApi.post(`/api/groups/${groupId}/expenses`, { data: split("Cab home", benId) })).status()).toBe(201);
  expect((await benApi.delete(`/api/groups/${groupId}/members/${benId}`)).status()).toBe(200);

  await asha.goto(`/groups/${groupId}`);
  await asha.getByText("Cab home").click();
  await asha.getByRole("button", { name: "Add again" }).click();

  const panel = sheet(asha);
  await expect(panel.getByLabel("Amount", { exact: true })).toHaveValue("600");
  await expect(panel.getByRole("button", { name: /Paid by you/ })).toBeVisible();
  await expect(panel.getByText("Ben Thomas")).toHaveCount(0);
  await expect(panel.getByText("1 person")).toBeVisible();
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(panel).toHaveCount(0);
  await expect(asha.getByRole("button", { name: /Cab home/ })).toHaveCount(2);
});

test("someone who joins later is in the next expense, and in a chip that was split with everyone", async ({ browser, isMobile }) => {
  const asha = await as(browser, "asha", isMobile);
  const name = `Flat ${Date.now()}`;
  const groupId = await createGroup(asha, name);
  await newExpense(asha, groupId, isMobile);
  await asha.getByLabel("Amount").fill("300");
  await asha.getByLabel("Description").fill("Wifi");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByRole("button", { name: /Wifi.*You paid ₹300/ })).toBeVisible();

  await benJoins(browser, asha, groupId, name, isMobile);
  await newExpense(asha, groupId, isMobile);
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "true");
  await asha.getByRole("group", { name: "Usual" }).getByRole("button", { name: "Wifi" }).click();
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "true");
});

/** A flat whose rent is always 30,000: Asha 2 shares, Ben 1. */
async function flatWithRent(browser: Browser, isMobile: boolean) {
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const { request, idOf, add } = await viaApi(browser, groupId);
  for (let i = 0; i < 3; i++) {
    await add({
      description: "Rent",
      amountMinor: 30_000_00,
      paidById: idOf("Asha Rao"),
      splitMode: "SHARES",
      people: [
        { userId: idOf("Asha Rao"), value: 2 },
        { userId: idOf("Ben Thomas"), value: 1 },
      ],
    });
  }
  return { asha, groupId, request };
}

test("a chip splits the way the expense was last split", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithRent(browser, isMobile);
  await newExpense(asha, groupId, isMobile);
  const panel = sheet(asha);
  await panel.getByRole("group", { name: "Usual" }).getByRole("button", { name: "Rent" }).click();
  await expect(panel.getByLabel("Amount", { exact: true })).toHaveValue("30000");
  await expect(panel.getByRole("listitem").filter({ hasText: "Ben Thomas" })).toContainText("₹10,000");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(panel).toHaveCount(0);
  await expect(asha.getByRole("button", { name: /Rent.*You paid ₹30,000.*you lent.*₹10,000/ })).toHaveCount(4);
});

test("amounts and percentages come back as entered in a chip, a copy and an edit", async ({ browser, isMobile }) => {
  test.skip(isMobile, "Same inputs on a phone; once is enough");
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const { idOf, add } = await viaApi(browser, groupId);
  const parts = (a: number, b: number) => [
    { userId: idOf("Asha Rao"), value: a },
    { userId: idOf("Ben Thomas"), value: b },
  ];
  const common = { amountMinor: 600_00, paidById: idOf("Asha Rao") };
  await add({ ...common, description: "Dinner", splitMode: "EXACT", people: parts(450_50, 149_50) });
  await add({ ...common, description: "Power", splitMode: "PERCENT", people: parts(66_67, 33_33) });

  for (const [description, label, value] of [
    ["Dinner", "Amount for Ben Thomas", "149.5"],
    ["Power", "Percent for Ben Thomas", "33.33"],
  ]) {
    await newExpense(asha, groupId, isMobile);
    await sheet(asha).getByRole("group", { name: "Usual" }).getByRole("button", { name: description }).click();
    await expect(sheet(asha).getByLabel(label)).toHaveValue(value);
    // Amounts only fit the total they came from: another total can't be saved until they add up.
    await sheet(asha).getByLabel("Amount", { exact: true }).fill("500");
    await expect(asha.getByRole("button", { name: /^Save/ })).toBeEnabled({ enabled: description === "Power" });

    for (const [button, title] of [
      ["Add again", "New expense"],
      ["Edit", "Edit expense"],
    ]) {
      await asha.goto(`/groups/${groupId}`);
      await asha.getByText(description).click();
      await asha.getByRole("button", { name: button }).click();
      const panel = asha.getByRole("dialog", { name: title });
      await expect(panel.getByLabel("Amount", { exact: true })).toHaveValue("600");
      await expect(panel.getByLabel(label)).toHaveValue(value);
      await expect(asha.getByRole("button", { name: /^Save/ })).toBeEnabled();
    }
  }
});

test("a chip's amount and split stay behind when you switch groups", async ({ browser, isMobile }) => {
  const { asha, groupId, request } = await flatWithRent(browser, isMobile);
  const tokyo = `Tokyo ${Date.now()}`;
  expect((await request.post("/api/groups", { data: { name: tokyo, emoji: "🗼", kind: "TRIP", currency: "JPY" } })).status()).toBe(201);

  await newExpense(asha, groupId, isMobile);
  const panel = sheet(asha);
  const amount = panel.getByLabel("Amount", { exact: true });
  await panel.getByRole("group", { name: "Usual" }).getByRole("button", { name: "Rent" }).click();
  await expect(amount).toHaveValue("30000");
  await expect(panel.getByText("Same as last time")).toBeVisible();

  await panel.getByRole("button", { name: tokyo }).click();
  await expect(amount).toHaveValue("");
  await expect(panel.getByText("Same as last time")).toHaveCount(0);
  // Only an equal split has people you can tick.
  await expect(panel.getByRole("button", { name: /You/, pressed: true })).toBeVisible();
});

test("Enter keeps what you typed unless it's that expense or you moved to one", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const { idOf, add } = await viaApi(browser, groupId);
  const people = [{ userId: idOf("Asha Rao") }, { userId: idOf("Ben Thomas") }];
  await add({ description: "Cab", amountMinor: 200_00, paidById: idOf("Asha Rao"), people });
  await add({ description: "Cab home", amountMinor: 310_00, paidById: idOf("Ben Thomas"), people });
  await add({ description: "Cab home", amountMinor: 320_00, paidById: idOf("Ben Thomas"), people });

  await newExpense(asha, groupId, isMobile);
  const panel = sheet(asha);
  const description = panel.getByLabel("Description");
  const options = panel.getByRole("option");

  // "Cab home" is used more, but "Cab" is what was typed.
  await description.fill("cab");
  await expect(options).toHaveText([/^Cab$/, /^Cab home$/]);
  await description.press("Enter");
  await expect(description).toHaveValue("Cab");
  await expect(panel.getByRole("button", { name: /Paid by you/ })).toBeVisible();

  // Something new that only starts like an old one stays as typed.
  await description.fill("ca");
  await expect(options).toHaveCount(2);
  await expect(panel.getByRole("option", { selected: true })).toHaveCount(0);
  await description.press("Enter");
  await expect(description).toHaveValue("ca");
  await expect(options).toHaveCount(0);

  // Moving to an option takes it, with its payer.
  await description.fill("cab h");
  await description.press("ArrowDown");
  await expect(panel.getByRole("option", { selected: true })).toHaveText("Cab home");
  await description.press("Enter");
  await expect(description).toHaveValue("Cab home");
  await expect(panel.getByRole("button", { name: /Paid by Ben/ })).toBeVisible();
});

test("typing straight after Add again isn't replaced, however slow the connection", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const { idOf, add } = await viaApi(browser, groupId);
  const people = [{ userId: idOf("Asha Rao") }, { userId: idOf("Ben Thomas") }];
  await add({ description: "Fuel", amountMinor: 600_00, paidById: idOf("Asha Rao"), people });

  await asha.goto(`/groups/${groupId}`);
  await asha.getByText("Fuel").click();
  await expect(asha.getByRole("button", { name: "Add again" })).toBeVisible();
  // From here on the expense takes 2 seconds to load.
  await asha.route(/\/api\/expenses\/[^/]+$/, async (route) => {
    await new Promise((done) => setTimeout(done, 2000));
    await route.continue();
  });
  await asha.getByRole("button", { name: "Add again" }).click();

  const panel = sheet(asha);
  const amount = panel.getByLabel("Amount", { exact: true });
  await expect(amount).toBeFocused();
  await asha.keyboard.type("750");
  await asha.waitForTimeout(3000);
  await expect(amount).toHaveValue("750");
  await expect(panel.getByLabel("Description")).toHaveValue("Fuel");
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(panel).toHaveCount(0);
  await expect(asha.getByRole("button", { name: /Fuel.*₹750/ })).toBeVisible();
});

test("opening search over an expense being edited keeps the edits", async ({ browser, isMobile }) => {
  test.skip(isMobile, "A keyboard shortcut");
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const { idOf, add } = await viaApi(browser, groupId);
  await add({ description: "Fuel", amountMinor: 600_00, paidById: idOf("Asha Rao"), people: [{ userId: idOf("Asha Rao") }] });

  await asha.goto(`/groups/${groupId}`);
  await asha.getByText("Fuel").click();
  await asha.getByRole("button", { name: "Edit" }).click();
  const amount = asha.getByRole("dialog", { name: "Edit expense" }).getByLabel("Amount", { exact: true });
  await expect(amount).toHaveValue("600");
  await amount.fill("750");
  // Search hides the sheet while it's open; closing it shows whether the edit is still there.
  const search = asha.getByPlaceholder("Groups, people, actions…");
  await asha.keyboard.press("Control+k");
  await expect(search).toBeVisible();
  await asha.keyboard.press("Control+k");
  await expect(search).toHaveCount(0);
  await asha.waitForTimeout(1000);
  await expect(amount).toHaveValue("750");
});

test("switching groups and back before members load still picks the right people", async ({ browser, isMobile }) => {
  const { asha, groupId } = await flatWithBen(browser, isMobile);
  const { request, idOf, add } = await viaApi(browser, groupId);
  const solo = `Solo ${Date.now()}`;
  expect((await request.post("/api/groups", { data: { name: solo, emoji: "🧘", kind: "TRIP", currency: "INR" } })).status()).toBe(201);
  const people = [{ userId: idOf("Asha Rao") }, { userId: idOf("Ben Thomas") }];
  await add({ description: "Fuel", amountMinor: 600_00, paidById: idOf("Asha Rao"), people });

  // This group's members don't load until we say so.
  let release = () => {};
  const held = new Promise<void>((done) => (release = done));
  await asha.route(`**/api/groups/${groupId}/members`, async (route) => {
    await held;
    await route.continue();
  });

  await newExpense(asha, groupId, isMobile);
  const panel = sheet(asha);
  await panel.getByRole("group", { name: "Usual" }).getByRole("button", { name: "Fuel" }).click();
  await panel.getByRole("button", { name: solo }).click();
  await expect(panel.getByRole("button", { name: /You/, pressed: true })).toBeVisible();
  await panel.getByRole("button", { name: /Flat/ }).first().click();
  release();
  await expect(benInSplit(asha)).toHaveAttribute("aria-pressed", "true");
});
