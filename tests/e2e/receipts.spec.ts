import { PrismaClient } from "@prisma/client";
import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import type { ReceiptDraftDTO } from "../../src/shared/contracts";
import { stateFile, USERS } from "./global-setup";

/** No test here may reach Gemini: API checks are turned away before the file would be sent, and the rest mock the endpoint. */

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const MB = 1024 * 1024;

const signedIn = async (browser: Browser, who: "asha" | "ben") => (await browser.newContext({ storageState: stateFile(who) })).request;

async function newGroup(request: APIRequestContext, name = `Receipts ${Date.now()}`, currency = "INR"): Promise<string> {
  const res = await request.post("/api/groups", { data: { name, emoji: "🧾", kind: "HOME", currency } });
  expect(res.status()).toBe(201);
  return (await res.json()).id;
}

async function extract(request: APIRequestContext, groupId: string, buffer: Buffer, name = "receipt.jpg", mimeType = "image/jpeg") {
  const res = await request.post("/api/receipts/extract", { multipart: { groupId, file: { name, mimeType, buffer } } });
  return { status: res.status(), error: (await res.json()).error as string };
}

test("only members can have a receipt read, and only photos and PDFs up to 5 MB", async ({ browser, isMobile, request }) => {
  test.skip(isMobile, "API check; once is enough");
  const asha = await signedIn(browser, "asha");
  const ben = await signedIn(browser, "ben");
  const groupId = await newGroup(asha);

  // AC14: signed out, and a group Ben isn't in.
  expect(await extract(request, groupId, JPEG)).toEqual({ status: 401, error: "Sign in to continue" });
  expect(await extract(ben, groupId, JPEG)).toEqual({ status: 404, error: "Group not found" });

  // AC14: the type comes from the bytes, whatever the browser says it is.
  const wrongType = { status: 400, error: "Use a JPEG, PNG or WebP photo, or a PDF" };
  expect(await extract(asha, groupId, Buffer.from("GIF89a"))).toEqual(wrongType);
  expect(await extract(asha, groupId, Buffer.from("total: 340"), "bill.pdf", "application/pdf")).toEqual(wrongType);
  expect(await extract(asha, groupId, Buffer.alloc(0))).toEqual(wrongType);

  // AC14: just over 5 MB (caught by the file's size), and well over (caught by the request's).
  const tooLarge = { status: 413, error: "That file is too large. The limit is 5 MB." };
  expect(await extract(asha, groupId, Buffer.concat([JPEG, Buffer.alloc(5 * MB)]))).toEqual(tooLarge);
  expect(await extract(asha, groupId, Buffer.concat([JPEG, Buffer.alloc(12 * MB)]))).toEqual(tooLarge);

  // Bad input.
  const noFile = await asha.post("/api/receipts/extract", { multipart: { groupId } });
  expect(noFile.status()).toBe(400);
  expect((await noFile.json()).error).toBe("Choose a photo or PDF");
  expect((await asha.post("/api/receipts/extract", { data: { groupId } })).status()).toBe(400);
});

test("without a key, receipts can't be read and the message says so", async ({ browser, isMobile }) => {
  test.skip(isMobile, "API check; once is enough");
  test.skip(!!process.env.GEMINI_API_KEY, "A key is set; the unit tests cover this too");
  const asha = await signedIn(browser, "asha");
  // AC16
  expect(await extract(asha, await newGroup(asha), JPEG)).toEqual({
    status: 503,
    error: "Reading receipts isn't set up here. Enter the details by hand.",
  });
});

test("over the daily cap, receipts aren't read", async ({ browser, isMobile }) => {
  test.skip(isMobile, "API check; once is enough");
  test.skip(!process.env.GEMINI_API_KEY, "Without a key nothing is read, so there is no cap to reach");
  const ben = await signedIn(browser, "ben");
  const groupId = await newGroup(ben);
  const limit = Number(process.env.RECEIPT_DAILY_LIMIT || 30);
  const prisma = new PrismaClient();
  try {
    const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { email: USERS.ben.email } });
    await prisma.receiptScan.createMany({ data: Array.from({ length: limit }, () => ({ userId, model: "e2e", ok: true })) });
    // AC18
    expect(await extract(ben, groupId, JPEG)).toEqual({
      status: 429,
      error: `You've reached the limit for reading receipts (${limit} in 24 hours). Enter the details by hand.`,
    });
    // The one turned away isn't kept, so it doesn't use up tomorrow's.
    expect(await prisma.receiptScan.count({ where: { userId } })).toBe(limit);
    await prisma.receiptScan.deleteMany({ where: { userId } });
  } finally {
    await prisma.$disconnect();
  }
});

// ── In the New expense sheet, with the endpoint mocked ────────────────

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const photo = { name: "bill.png", type: "image/png", base64: PNG };

const BILL: ReceiptDraftDTO = {
  isReceipt: true,
  merchant: "Third Wave Coffee",
  total: "1,240.50",
  currency: "INR",
  date: "2026-01-15",
  category: "FOOD",
  lineItems: [
    { name: "Flat white", amount: "240.00" },
    { name: "Breakfast", amount: "1,000.50" },
  ],
  uncertain: null,
};
const RIDE: ReceiptDraftDTO = { ...BILL, merchant: "Uber", total: "₹340", category: "TRANSPORT", lineItems: [] };

async function openSheet(browser: Browser, isMobile: boolean, groupId: string) {
  const context = await browser.newContext({
    storageState: stateFile("asha"),
    ...(isMobile ? { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true } : {}),
  });
  const page = await context.newPage();
  await page.goto(`/groups/${groupId}`);
  await page
    .getByRole("button", { name: isMobile ? "New expense" : "Expense" })
    .last()
    .click();
  await expect(page.getByLabel("Amount")).toBeFocused();
  return page;
}

const mock = (page: Page, draft: ReceiptDraftDTO) => page.route("**/api/receipts/extract", (route) => route.fulfill({ json: draft }));

const choose = (page: Page, files = [photo]) =>
  page
    .getByLabel("Receipt photo or PDF")
    .setInputFiles(files.map((f) => ({ name: f.name, mimeType: f.type, buffer: Buffer.from(f.base64, "base64") })));

/** Drops or pastes files where the focus is, as the browser would. Returns whether the page took them. */
const give = (page: Page, how: "drop" | "paste", files = [photo], text = "") =>
  page.evaluate(
    ({ how, files, text }) => {
      const data = new DataTransfer();
      for (const f of files) {
        const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0));
        data.items.add(new File([bytes], f.name, { type: f.type }));
      }
      if (text) data.setData("text/plain", text);
      const init = { bubbles: true, cancelable: true };
      const event =
        how === "drop"
          ? new DragEvent("drop", { ...init, dataTransfer: data })
          : new ClipboardEvent("paste", { ...init, clipboardData: data });
      return !document.activeElement!.dispatchEvent(event);
    },
    { how, files, text },
  );

const FROM_RECEIPT = "From receipt — check before saving";

test("a receipt fills in the form, and only what you save is saved", async ({ browser, isMobile }) => {
  const asha = await signedIn(browser, "asha");
  const groupId = await newGroup(asha);
  const rows = async () => (await (await asha.get(`/api/groups/${groupId}/ledger`)).json()).rows;
  const page = await openSheet(browser, isMobile, groupId);
  await mock(page, BILL);

  // AC15: dropped on a computer, chosen with the button on a phone.
  if (isMobile) await choose(page);
  else expect(await give(page, "drop")).toBe(true);
  await expect(page.getByText(FROM_RECEIPT)).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("1240.5");
  await expect(page.getByLabel("Description")).toHaveValue("Third Wave Coffee");
  await expect(page.getByLabel("Date")).toHaveValue("2026-01-15");
  await expect(page.getByRole("button", { name: "Category: Food & drink" })).toBeVisible();
  await expect(page.getByPlaceholder("Note")).toHaveValue("Flat white: 240.00\nBreakfast: 1,000.50");
  expect(await rows()).toHaveLength(0);

  // Fix the total, then save.
  await page.getByLabel("Amount").fill("1300");
  await page.getByLabel("Description").fill("Breakfast with Ben");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText(/₹1,300 added to/)).toBeVisible();
  const [row, ...others] = await rows();
  expect(others).toHaveLength(0);
  expect(row).toMatchObject({ description: "Breakfast with Ben", amountMinor: 130_000, date: "2026-01-15", category: "FOOD" });
});

test("a pasted ride screenshot fills in the fare; pasted text stays text", async ({ browser, isMobile }) => {
  test.skip(isMobile, "Pasting is for computers; phones use the button");
  const page = await openSheet(browser, false, await newGroup(await signedIn(browser, "asha")));
  await mock(page, RIDE);

  // Cells copied from a spreadsheet come with a picture of themselves.
  expect(await give(page, "paste", [photo], "450")).toBe(false);
  expect(await give(page, "paste", [], "450")).toBe(false);
  await expect(page.getByRole("button", { name: "Scan receipt" })).toBeVisible();

  // It works wherever the focus is, even on the sheet itself.
  await page.getByRole("dialog", { name: "New expense" }).focus();
  expect(await give(page, "paste")).toBe(true);
  await expect(page.getByText(FROM_RECEIPT)).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("340");
  await expect(page.getByLabel("Description")).toHaveValue("Uber");
  await expect(page.getByRole("button", { name: "Category: Transport" })).toBeVisible();
});

test("a receipt in another currency leaves the amount to you, until you pick a group that uses it", async ({ browser, isMobile }) => {
  const asha = await signedIn(browser, "asha");
  const trip = `New York ${Date.now()}`;
  await newGroup(asha, trip, "USD");
  const page = await openSheet(browser, isMobile, await newGroup(asha));
  await mock(page, { ...BILL, total: "56.58", currency: "USD", uncertain: "the tip was handwritten" });

  await choose(page);
  await expect(page.getByText("This receipt is in USD (total 56.58), but the group uses INR. Enter the amount yourself.")).toBeVisible();
  await expect(page.getByText("Check this: the tip was handwritten")).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("");
  await expect(page.getByRole("button", { name: /^Save/ })).toBeDisabled();

  await page.getByRole("button", { name: trip }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("56.58");
  await expect(page.getByText(/This receipt is in USD/)).toHaveCount(0);
  await expect(page.getByText("Check this: the tip was handwritten")).toBeVisible();
});

test("when receipts can't be read, the sheet says why and you can still add the expense", async ({ browser, isMobile }) => {
  const page = await openSheet(browser, isMobile, await newGroup(await signedIn(browser, "asha")));
  const notSetUp = "Reading receipts isn't set up here. Enter the details by hand.";

  // AC16
  await page.route("**/api/receipts/extract", (route) => route.fulfill({ status: 503, json: { error: notSetUp } }));
  await choose(page);
  await expect(page.getByText(notSetUp)).toBeVisible();

  // Not a receipt: nothing is filled in.
  await page.unroute("**/api/receipts/extract");
  await mock(page, { ...BILL, isReceipt: false });
  await choose(page);
  await expect(page.getByText("This doesn't look like a receipt")).toBeVisible();
  await expect(page.getByText(notSetUp)).toHaveCount(0);

  // Files that can't be used never leave the browser.
  let sent = 0;
  page.on("request", (r) => void (sent += Number(r.url().endsWith("/api/receipts/extract"))));
  await choose(page, [{ name: "notes.txt", type: "text/plain", base64: "aGVsbG8=" }]);
  await expect(page.getByText("Can't open that file here. Use a JPEG, PNG or WebP photo, or a PDF.")).toBeVisible();
  await give(page, "drop", [photo, photo]);
  await expect(page.getByText("One receipt at a time")).toBeVisible();
  expect(sent).toBe(0);

  await expect(page.getByText(FROM_RECEIPT)).toHaveCount(0);
  await expect(page.getByLabel("Description")).toHaveValue("");
  await page.getByLabel("Amount").fill("340");
  await page.getByRole("button", { name: /^Save/ }).click();
  await expect(page.getByText(/₹340 added to/)).toBeVisible();
});

test("you can cancel a read, and what you type during one stays", async ({ browser, isMobile }) => {
  const page = await openSheet(browser, isMobile, await newGroup(await signedIn(browser, "asha")));
  let answer = () => {};
  await page.route("**/api/receipts/extract", async (route) => {
    await new Promise<void>((resolve) => (answer = resolve));
    await route.fulfill({ json: BILL }).catch(() => {});
  });

  await choose(page);
  await expect(page.getByText("Reading…")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Scan receipt" })).toBeVisible();
  answer();

  const second = page.waitForRequest("**/api/receipts/extract");
  await choose(page);
  await second;
  await page.getByLabel("Description").fill("Coffee with Ben");
  await expect(page.getByLabel("Amount")).toHaveValue("");
  answer();
  await expect(page.getByText(FROM_RECEIPT)).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("1240.5");
  await expect(page.getByLabel("Description")).toHaveValue("Coffee with Ben");
});

test("photos are shrunk before they're sent, and PDFs aren't touched", async ({ browser, isMobile }) => {
  test.skip(isMobile, "Same code on phones; once is enough");
  const page = await openSheet(browser, false, await newGroup(await signedIn(browser, "asha")));
  // Playwright can't see uploaded files in a request, so look at the form as it's sent.
  await page.evaluate((draft) => {
    const w = window as unknown as { sent: object };
    const real = window.fetch;
    window.fetch = async (url, init) => {
      if (url !== "/api/receipts/extract") return real(url, init);
      const file = (init!.body as FormData).get("file") as File;
      const size = file.type === "image/jpeg" ? await createImageBitmap(file) : null;
      w.sent = { type: file.type, bytes: file.size, width: size?.width, height: size?.height };
      return Response.json(draft);
    };
  }, BILL);
  const sent = () => page.evaluate(() => (window as unknown as { sent: object }).sent);

  const big = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 1500, height: 3000 });
    canvas.getContext("2d")!.fillRect(0, 0, 700, 700);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await give(page, "drop", [{ name: "big.png", type: "image/png", base64: big }]);
  await expect(page.getByText(FROM_RECEIPT)).toBeVisible();
  expect(await sent()).toMatchObject({ type: "image/jpeg", width: 1000, height: 2000 });

  await give(page, "drop", [{ name: "bill.pdf", type: "application/pdf", base64: Buffer.from("%PDF-1.7 bill").toString("base64") }]);
  await expect.poll(sent).toMatchObject({ type: "application/pdf", bytes: 13 });
});
