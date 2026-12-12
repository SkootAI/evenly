import { PrismaClient } from "@prisma/client";
import { expect, test, type APIRequestContext, type Browser } from "@playwright/test";
import { stateFile, USERS } from "./global-setup";

/** No test here may reach Gemini: each request is turned away before the file would be sent. */

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const MB = 1024 * 1024;

const signedIn = async (browser: Browser, who: "asha" | "ben") => (await browser.newContext({ storageState: stateFile(who) })).request;

async function newGroup(request: APIRequestContext): Promise<string> {
  const res = await request.post("/api/groups", {
    data: { name: `Receipts ${Date.now()}`, emoji: "🧾", kind: "HOME", currency: "INR" },
  });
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
