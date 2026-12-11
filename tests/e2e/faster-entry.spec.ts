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
  const ben = await as(browser, "ben", isMobile);
  const name = `Flat ${Date.now()}`;
  const groupId = await createGroup(asha, name);
  await asha.goto(`/groups/${groupId}/settings`);
  const code = (await asha.getByText("/join/").textContent())!.split("/join/")[1].trim();
  await ben.goto(`/join/${code}`);
  await ben.getByRole("button", { name: "Join group" }).click();
  // The join page shows the name too; landing on the group's page means he's in.
  await expect(ben).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await expect(ben.getByRole("heading", { name })).toBeVisible();
  return { asha, groupId };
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
    // Keyboard: Escape closes only the list, Enter picks.
    await description.fill("gr");
    await expect(asha.getByRole("option", { name: "Groceries" })).toBeVisible();
    await asha.keyboard.press("Escape");
    await expect(asha.getByRole("option")).toHaveCount(0);
    await expect(sheet(asha)).toBeVisible();
    await description.fill("groc");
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
