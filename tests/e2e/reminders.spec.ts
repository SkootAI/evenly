import { execSync } from "node:child_process";
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { stateFile, USERS } from "./global-setup";

const MAILPIT = "http://localhost:8025";
const BEN = USERS.ben.email;

async function as(browser: Browser, who: "asha" | "ben", isMobile: boolean) {
  const context = await browser.newContext({
    storageState: stateFile(who),
    ...(isMobile ? { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true } : {}),
  });
  return context.newPage();
}

const inbox = (email: string) => `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`;

async function inboxCount(request: APIRequestContext, email: string): Promise<number> {
  return (await (await request.get(inbox(email))).json()).messages_count;
}

/** Runs the weekly reminder job once, for one person, and returns what it printed. */
function runWeekly(email: string) {
  return execSync(`npm run job -- reminders ${email}`, { encoding: "utf8", stdio: "pipe" });
}

async function setReminders(page: Page, remindersEnabled: boolean) {
  expect((await page.request.patch("/api/me", { data: { remindersEnabled } })).ok()).toBe(true);
}

async function newGroup(page: Page, name: string): Promise<string> {
  const res = await page.request.post("/api/groups", { data: { name, emoji: "🏠", kind: "HOME", currency: "INR" } });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

/** A new group where Asha paid ₹1,200 for the two of them, so Ben owes Asha ₹600. */
async function benOwesAsha(asha: Page, ben: Page) {
  const name = `Flat ${Date.now()}`;
  const id = await newGroup(asha, name);
  const { inviteCode } = await (await asha.request.get(`/api/groups/${id}`)).json();
  expect((await ben.request.post(`/api/join/${inviteCode}`)).ok()).toBe(true);
  const { memberList } = (await (await asha.request.get(`/api/groups/${id}`)).json()) as { memberList: { id: string; name: string }[] };
  const ashaId = memberList.find((m) => m.name === USERS.asha.name)!.id;
  const benId = memberList.find((m) => m.name === USERS.ben.name)!.id;
  const expense = await asha.request.post(`/api/groups/${id}/expenses`, {
    data: {
      description: "Groceries",
      amountMinor: 120_000,
      date: new Date().toISOString().slice(0, 10),
      category: "GROCERIES",
      paidById: ashaId,
      splitMode: "EQUAL",
      people: [{ userId: ashaId }, { userId: benId }],
    },
  });
  expect(expense.status()).toBe(201);
  return { id, name, ashaId, benId };
}

test("remind someone who owes you, once a day", async ({ browser, isMobile, request }) => {
  const asha = await as(browser, "asha", isMobile);
  const ben = await as(browser, "ben", isMobile);
  await setReminders(ben, true);
  const group = await benOwesAsha(asha, ben);
  await request.delete(inbox(BEN));

  // AC1: one email to Ben, with the amount and a link to settle up.
  await asha.goto(`/groups/${group.id}/balances`);
  await asha.getByRole("button", { name: "Remind" }).click();
  await expect(asha.getByText("Reminder sent to Ben")).toBeVisible();
  await expect.poll(() => inboxCount(request, BEN)).toBe(1);
  const { messages } = await (await request.get(inbox(BEN))).json();
  const message = await (await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
  expect(message.Subject).toBe(`Asha reminded you: you owe ₹600 in ${group.name}`);
  expect(message.Text).toContain("₹600");
  expect(message.Text).toContain(`/groups/${group.id}/balances`);
  expect(message.Text).toContain("/settings");
  expect(`${message.Text}${message.HTML}`).not.toContain(USERS.asha.email);

  // AC2: again the same day, from the balances page or the person page, sends nothing.
  await asha.getByRole("button", { name: "Remind" }).click();
  await expect(asha.getByText("Already reminded today")).toBeVisible();
  await asha.goto(`/people/${group.benId}`);
  // Earlier tests leave Ben owing Asha in other groups too; use this group's row (the innermost div holding its link).
  const row = asha
    .locator("div")
    .filter({ has: asha.getByRole("link", { name: group.name }) })
    .last();
  await row.getByRole("button", { name: "Remind" }).click();
  await expect(asha.getByText("Already reminded today")).toBeVisible();
  expect(await inboxCount(request, BEN)).toBe(1);

  // Only the person who is owed sees Remind.
  await ben.goto(`/groups/${group.id}/balances`);
  await expect(ben.getByText("You owe ₹600")).toBeVisible();
  await expect(ben.getByRole("button", { name: "Remind" })).toHaveCount(0);
});

test("email links open the right page, signed in or out", async ({ browser, isMobile, request }) => {
  test.skip(isMobile, "Link check; once is enough");
  const asha = await as(browser, "asha", false);
  const ben = await as(browser, "ben", false);
  await setReminders(ben, true);
  const group = await benOwesAsha(asha, ben);
  const newest = async (text: RegExp) => {
    let found = "";
    await expect
      .poll(async () => {
        const { messages } = await (await request.get(inbox(BEN))).json();
        if (!messages?.length) return "";
        const { Text } = await (await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
        return (found = (Text as string).match(text)?.[0] ?? "");
      })
      .not.toBe("");
    return found;
  };
  await request.delete(inbox(BEN));
  expect((await asha.request.post(`/api/groups/${group.id}/reminders`, { data: { toUserId: group.benId } })).ok()).toBe(true);
  const settle = await newest(/http\S+\/balances/);
  const turnOff = await newest(/http\S+\/settings/);

  for (const [link, path] of [
    [settle, `/groups/${group.id}/balances`],
    [turnOff, "/settings"],
  ]) {
    await ben.goto(link);
    await expect(ben).toHaveURL(path);

    const signedOut = await (await browser.newContext()).newPage();
    await signedOut.goto(link);
    await request.delete(inbox(BEN));
    await signedOut.getByLabel("Email").fill(BEN);
    await signedOut.getByRole("button", { name: "Continue with email" }).click();
    await signedOut.goto(await newest(/http\S+magic-link\/verify\S+/));
    await expect(signedOut).toHaveURL(path);
    await signedOut.context().close();
  }
});

test("remind checks who owes whom and who is asking", async ({ browser, isMobile, request }) => {
  test.skip(isMobile, "API check; once is enough");
  const asha = await as(browser, "asha", false);
  const ben = await as(browser, "ben", false);
  await setReminders(asha, true);
  await setReminders(ben, true);
  const group = await benOwesAsha(asha, ben);
  const elsewhere = await newGroup(asha, `Private ${Date.now()}`);
  await request.delete(inbox(BEN));
  await request.delete(inbox(USERS.asha.email));
  const remind = (page: Page | APIRequestContext, groupId: string, toUserId: string) =>
    ("request" in page ? page.request : page).post(`/api/groups/${groupId}/reminders`, { data: { toUserId } });

  // AC3: Asha doesn't owe Ben, so Ben can't remind her; nobody can remind themselves.
  const notOwed = await remind(ben, group.id, group.ashaId);
  expect(notOwed.status()).toBe(400);
  expect((await notOwed.json()).error).toBe("They don't owe you anything here");
  expect((await remind(asha, group.id, group.ashaId)).status()).toBe(400);

  // AC3: a group Ben isn't in, and a signed-out request.
  expect((await remind(ben, elsewhere, group.ashaId)).status()).toBe(404);
  expect((await remind(request, group.id, group.benId)).status()).toBe(401);

  // Bad input.
  expect((await ben.request.post(`/api/groups/${group.id}/reminders`, { data: { toUserId: "" } })).status()).toBe(400);
  expect((await ben.request.post(`/api/groups/${group.id}/reminders`, { data: "not json" })).status()).toBe(400);

  expect(await inboxCount(request, BEN)).toBe(0);
  expect(await inboxCount(request, USERS.asha.email)).toBe(0);
});

test("no reminder emails for someone who turned them off", async ({ browser, isMobile, request }) => {
  const asha = await as(browser, "asha", isMobile);
  const ben = await as(browser, "ben", isMobile);
  await setReminders(ben, true);
  const group = await benOwesAsha(asha, ben);
  await request.delete(inbox(BEN));

  // AC5 (Remind part): Ben turns reminders off in Settings.
  await ben.goto("/settings");
  const toggle = ben.getByRole("switch", { name: "Reminder emails" });
  await expect(toggle).toBeChecked();
  await toggle.click();
  await expect(ben.getByText("Turned off")).toBeVisible();
  await ben.reload();
  await expect(ben.getByRole("switch", { name: "Reminder emails" })).not.toBeChecked();

  try {
    await asha.goto(`/groups/${group.id}/balances`);
    await asha.getByRole("button", { name: "Remind" }).click();
    await expect(asha.getByText("Ben has turned off reminder emails")).toBeVisible();
    // AC5 (weekly part): the job skips Ben altogether, so nothing is sent or held for him.
    expect(runWeekly(BEN)).toMatch(/: 0 sent, 0 already sent, 0 failed/);
    expect(await inboxCount(request, BEN)).toBe(0);
  } finally {
    await setReminders(ben, true);
  }

  // Nothing was held back for today: once Ben turns them on again, Asha's reminder goes out.
  await asha.getByRole("button", { name: "Remind" }).click();
  await expect(asha.getByText("Reminder sent to Ben")).toBeVisible();
  await expect.poll(() => inboxCount(request, BEN)).toBe(1);
});

test("weekly email goes to people who owe, once a week", async ({ browser, isMobile, request }) => {
  test.skip(isMobile, "Job check; once is enough");
  test.setTimeout(120_000);
  const asha = await as(browser, "asha", false);
  const ben = await as(browser, "ben", false);
  await setReminders(ben, true);
  const group = await benOwesAsha(asha, ben);
  await request.delete(inbox(BEN));
  await request.delete(inbox(USERS.asha.email));

  // AC4: run twice, one email.
  expect(runWeekly(BEN)).toMatch(/: 1 sent, 0 already sent, 0 failed/);
  expect(runWeekly(BEN)).toMatch(/: 0 sent, 1 already sent, 0 failed/);
  await expect.poll(() => inboxCount(request, BEN)).toBe(1);
  const { messages } = await (await request.get(inbox(BEN))).json();
  const message = await (await request.get(`${MAILPIT}/api/v1/message/${messages[0].ID}`)).json();
  expect(message.Subject).toMatch(/^Settle up: you owe/);
  expect(message.Text).toContain(`${group.name}: ₹600 to ${USERS.asha.name}`);
  expect(message.Text).toContain(`/groups/${group.id}/balances`);
  expect(message.Text).toContain("/settings");

  // Asha is only owed here, so this group is in no weekly email to her. Other specs can leave her owing Ben
  // elsewhere, so check this group rather than an empty inbox (the planner's unit test covers "only owed, no email").
  const toAsha = runWeekly(USERS.asha.email);
  expect(toAsha).toMatch(/: [01] sent, 0 already sent, 0 failed/);
  await expect.poll(() => inboxCount(request, USERS.asha.email)).toBe(toAsha.includes(": 1 sent") ? 1 : 0);
  const { messages: ashaMessages } = await (await request.get(inbox(USERS.asha.email))).json();
  for (const { ID } of ashaMessages ?? []) {
    const { Text } = await (await request.get(`${MAILPIT}/api/v1/message/${ID}`)).json();
    expect(Text).not.toContain(group.name);
  }
});
