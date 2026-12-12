import { expect, test, type Browser, type Page } from "@playwright/test";
import { stateFile } from "./global-setup";

const MAILPIT = "http://localhost:8025";

async function as(browser: Browser, who: "asha" | "ben", isMobile: boolean) {
  const context = await browser.newContext({
    storageState: stateFile(who),
    ...(isMobile ? { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true } : {}),
  });
  return context.newPage();
}

async function createGroup(page: Page, name: string) {
  await page.goto("/groups");
  await page
    .getByRole("button", { name: /New group/ })
    .first()
    .click();
  await page.getByLabel("Group name").fill(name);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return page.url().split("/groups/")[1];
}

async function inviteCode(page: Page, groupId: string) {
  await page.goto(`/groups/${groupId}/settings`);
  const text = await page.getByText("/join/").textContent();
  return text!.split("/join/")[1].trim();
}

test("split an expense, see who owes, settle up", async ({ browser, isMobile }) => {
  const asha = await as(browser, "asha", isMobile);
  const ben = await as(browser, "ben", isMobile);
  const name = `Flat ${Date.now()}`;
  const groupId = await createGroup(asha, name);

  // Ben joins through the invite link.
  const code = await inviteCode(asha, groupId);
  await ben.goto(`/join/${code}`);
  await ben.getByRole("button", { name: "Join group" }).click();
  await expect(ben.getByRole("heading", { name })).toBeVisible();

  // Asha pays 1,200 for both of them.
  await asha.goto(`/groups/${groupId}`);
  await asha
    .getByRole("button", { name: isMobile ? "New expense" : "Expense" })
    .last()
    .click();
  await asha.getByLabel("Amount").fill("1200");
  await asha.getByLabel("Description").fill("Groceries");
  await expect(asha.getByRole("dialog").getByText("2 people")).toBeVisible();
  await asha.getByRole("button", { name: /^Save/ }).click();
  await expect(asha.getByText("you lent")).toBeVisible();
  await expect(asha.getByText("Owed ₹600")).toBeVisible();

  // Ben sees he owes 600 and settles.
  await ben.goto(`/groups/${groupId}/balances`);
  await expect(ben.getByText("You owe ₹600")).toBeVisible();
  await ben.getByRole("button", { name: "Settle" }).first().click();
  await ben.getByRole("button", { name: "Record payment" }).click();
  await expect(ben.getByText("All square")).toBeVisible();
  await ben.reload();
  await expect(ben.getByText("You're square")).toBeVisible();
});

test("delete an expense and undo it", async ({ browser, isMobile }) => {
  const asha = await as(browser, "asha", isMobile);
  const groupId = await createGroup(asha, `Trip ${Date.now()}`);
  await asha.goto(`/groups/${groupId}`);
  await asha
    .getByRole("button", { name: isMobile ? "New expense" : "Expense" })
    .last()
    .click();
  await asha.getByLabel("Amount").fill("450");
  await asha.getByLabel("Description").fill("Cab to airport");
  await asha.getByRole("button", { name: /^Save/ }).click();

  await asha.getByText("Cab to airport").click();
  await asha.getByRole("button", { name: "Edit" }).click();
  await asha.getByRole("button", { name: "Delete expense" }).click();
  await expect(asha.getByText("Cab to airport")).toHaveCount(0);
  await asha.getByRole("button", { name: "Undo" }).click();
  await expect(asha.getByText("Cab to airport")).toBeVisible();
});

test("people outside a group can't read or write it", async ({ browser, isMobile }) => {
  test.skip(isMobile, "API check; once is enough");
  const asha = await as(browser, "asha", false);
  const ben = await as(browser, "ben", false);
  const groupId = await createGroup(asha, `Private ${Date.now()}`);

  for (const path of [
    `/api/groups/${groupId}`,
    `/api/groups/${groupId}/ledger`,
    `/api/groups/${groupId}/members`,
    `/api/groups/${groupId}/activity`,
  ]) {
    expect((await ben.request.get(path)).status(), path).toBe(404);
  }
  const write = await ben.request.post(`/api/groups/${groupId}/expenses`, {
    data: {
      description: "x",
      amountMinor: 100,
      date: "2026-01-01",
      category: "OTHER",
      paidById: "x",
      splitMode: "EQUAL",
      people: [{ userId: "x" }],
    },
  });
  expect(write.status()).toBe(404);
  expect((await asha.request.get(`/api/groups/${groupId}/ledger`)).status()).toBe(200);

  const page = await ben.goto(`/groups/${groupId}`);
  expect(page?.status()).toBe(404);
});

test("signed-out visitors go to sign in", async ({ page }) => {
  await page.goto("/groups");
  await expect(page).toHaveURL(/\/sign-in/);
  await expect(page.getByRole("button", { name: "Continue with email" })).toBeVisible();
  expect((await page.request.get("/api/activity")).status()).toBe(401);
});

test("signs in with an email link that works once", async ({ page, browser, request }, info) => {
  const email = `cara.${info.project.name}.e2e@example.test`;
  const search = `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`;
  await request.delete(search);

  await page.goto("/sign-in?next=/groups");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await expect(page.getByText("Check your inbox")).toBeVisible();

  let id = "";
  await expect.poll(async () => (id = (await (await request.get(search)).json()).messages?.[0]?.ID ?? "")).not.toBe("");
  const message = await (await request.get(`${MAILPIT}/api/v1/message/${id}`)).json();
  const link = (message.Text as string).match(/http\S+magic-link\/verify\S+/)?.[0];
  expect(link).toBeTruthy();

  await page.goto(link!);
  await expect(page).toHaveURL(/\/groups$/);

  const other = await (await browser.newContext()).newPage();
  await other.goto(link!);
  await expect(other.getByRole("alert")).toHaveText("That link has expired. Send a new one.");
});

test("search finds a group and opens it", async ({ browser, isMobile }) => {
  const asha = await as(browser, "asha", isMobile);
  const name = `Lunch ${Date.now()}`;
  const groupId = await createGroup(asha, name);
  await asha.goto("/");
  await asha.getByRole("button", { name: "Search" }).click();
  await asha.getByPlaceholder("Groups, people, actions…").fill(name.split(" ")[1]);
  await asha.getByRole("option", { name }).click();
  await expect(asha).toHaveURL(new RegExp(`/groups/${groupId}$`));
});
