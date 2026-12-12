import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/server/http";

/** The real route, service and extractor, with the session, database and Gemini faked. Nothing here reaches Gemini. */

type Scan = { id: string; userId: string; model: string; ok: boolean; createdAt: Date; inputTokens?: number; outputTokens?: number };
const db = vi.hoisted(() => ({ scans: [] as Scan[] }));

vi.mock("@/server/auth/session", () => ({ requireViewer: async () => ({ id: "asha", timezone: "Asia/Kolkata" }) }));
vi.mock("@/server/modules/groups/groups.service", () => ({
  groupsService: {
    requireMember: async (groupId: string) => {
      if (groupId !== "flat") throw new HttpError(404, "Group not found");
    },
  },
}));
vi.mock("@/server/modules/receipts/receipts.repository", () => ({
  receiptsRepository: {
    start: async (userId: string, model: string) => {
      const scan = { id: `scan-${db.scans.length}`, userId, model, ok: false, createdAt: new Date() };
      db.scans.push(scan);
      return scan;
    },
    countSince: async (userId: string, since: Date) => db.scans.filter((s) => s.userId === userId && s.createdAt > since).length,
    finish: async (id: string, ok: boolean, usage?: object) =>
      void Object.assign(
        db.scans.find((s) => s.id === id)!,
        { ok, ...usage },
      ),
    remove: async (id: string) => void (db.scans = db.scans.filter((s) => s.id !== id)),
  },
}));
vi.mock("node:timers/promises", () => ({ setTimeout: async () => {} }));

const { POST } = await import("@/app/api/receipts/extract/route");

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const DRAFT = {
  isReceipt: true,
  merchant: "Third Wave Coffee",
  total: "1,240.50",
  currency: "INR",
  date: "2026-12-05",
  category: "FOOD",
  lineItems: [{ name: "Flat white", amount: "240.00" }],
  uncertain: null,
};

const gemini = vi.fn<typeof fetch>();
const reply = (draft: unknown, usage: object = { promptTokenCount: 1400, candidatesTokenCount: 200 }) =>
  Response.json({
    candidates: [{ content: { parts: [{ text: typeof draft === "string" ? draft : JSON.stringify(draft) }] }, finishReason: "STOP" }],
    usageMetadata: usage,
  });
const refusal = (status: number, code: string) => Response.json({ error: { status: code, message: "details" } }, { status });

async function scan(opts: { bytes?: Uint8Array<ArrayBuffer>; groupId?: string; signal?: AbortSignal; length?: string | null } = {}) {
  const form = new FormData();
  form.set("groupId", opts.groupId ?? "flat");
  form.set("file", new File([opts.bytes ?? JPEG], "receipt.jpg", { type: "image/jpeg" }));
  // Browsers send Content-Length; a Request built in Node doesn't have it.
  const encoded = new Response(form);
  const body = await encoded.arrayBuffer();
  const headers = new Headers({ "content-type": encoded.headers.get("content-type")! });
  if (opts.length !== null) headers.set("content-length", opts.length ?? String(body.byteLength));
  const req = new Request("http://localhost/api/receipts/extract", { method: "POST", body, headers, signal: opts.signal });
  const res = await POST(req, undefined);
  return { status: res.status, data: await res.json() };
}

const log = vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(() => {
  db.scans = [];
  gemini.mockReset().mockImplementation(async () => reply(DRAFT));
  log.mockClear();
  vi.stubGlobal("fetch", gemini);
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("RECEIPT_MODEL", "");
  vi.stubEnv("RECEIPT_DAILY_LIMIT", "");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("reading a receipt", () => {
  it("returns the draft and records only what the scan cost", async () => {
    expect(await scan()).toEqual({ status: 200, data: DRAFT });
    expect(db.scans).toEqual([
      {
        id: "scan-0",
        userId: "asha",
        model: "gemini-3.1-flash-lite",
        ok: true,
        createdAt: expect.any(Date),
        inputTokens: 1400,
        outputTokens: 200,
      },
    ]);
  });

  it("sends the file inline, with its real type and the key in a header", async () => {
    await scan({ bytes: new Uint8Array(Buffer.from("%PDF-1.7 bill")) });
    const [url, init] = gemini.mock.calls[0];
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent");
    expect(init?.headers).toMatchObject({ "x-goog-api-key": "test-key" });
    const sent = JSON.parse(init?.body as string);
    expect(sent.contents[0].parts[0]).toEqual({
      inlineData: { mimeType: "application/pdf", data: Buffer.from("%PDF-1.7 bill").toString("base64") },
    });
    expect(sent.generationConfig).toMatchObject({
      responseMimeType: "application/json",
      thinkingConfig: { thinkingLevel: "MINIMAL" },
    });
  });

  it("uses RECEIPT_MODEL when it's set", async () => {
    vi.stubEnv("RECEIPT_MODEL", "gemini-next");
    await scan();
    expect(gemini.mock.calls[0][0]).toContain("/models/gemini-next:generateContent");
    expect(db.scans[0].model).toBe("gemini-next");
  });

  it("keeps at most 15 line items", async () => {
    gemini.mockResolvedValue(reply({ ...DRAFT, lineItems: Array.from({ length: 20 }, (_, i) => ({ name: `Item ${i}`, amount: "10" })) }));
    expect((await scan()).data.lineItems).toHaveLength(15);
  });
});

describe("what can't be read", () => {
  it("says so when no key is set (AC16)", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(await scan()).toEqual({
      status: 503,
      data: { error: "Reading receipts isn't set up here. Enter the details by hand." },
    });
    expect(gemini).not.toHaveBeenCalled();
    expect(db.scans).toEqual([]);
  });

  it("rejects other groups, other file types and files over 5 MB before calling Gemini (AC14)", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    big.set(JPEG);
    expect((await scan({ groupId: "elsewhere" })).status).toBe(404);
    expect((await scan({ bytes: new Uint8Array(Buffer.from("GIF89a")) })).status).toBe(400);
    expect((await scan({ bytes: new Uint8Array() })).status).toBe(400);
    expect(await scan({ bytes: big })).toEqual({ status: 413, data: { error: "That file is too large. The limit is 5 MB." } });
    expect((await scan({ length: String(20 * 1024 * 1024) })).status).toBe(413);
    expect((await scan({ length: null })).status).toBe(411);
    expect(gemini).not.toHaveBeenCalled();
    expect(db.scans).toEqual([]);
  });

  it("accepts a file of exactly 5 MB", async () => {
    const full = new Uint8Array(5 * 1024 * 1024);
    full.set(JPEG);
    expect((await scan({ bytes: full })).status).toBe(200);
  });

  it("tries once more when Gemini is busy", async () => {
    gemini.mockResolvedValueOnce(refusal(503, "UNAVAILABLE"));
    expect((await scan()).status).toBe(200);
    expect(gemini).toHaveBeenCalledTimes(2);

    gemini.mockReset().mockImplementation(async () => refusal(429, "RESOURCE_EXHAUSTED"));
    const busy = await scan();
    expect(busy.status).toBe(503);
    expect(busy.data.error).toMatch(/busy/);
    expect(gemini).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["an error", async () => refusal(400, "INVALID_ARGUMENT"), "receipt: not read (HTTP 400 INVALID_ARGUMENT)"],
    ["an error page", async () => new Response("<html>", { status: 500 }), "receipt: not read (HTTP 500)"],
    ["something that isn't JSON", async () => reply("Third Wave Coffee 1,24"), "receipt: not read (unusable reply (STOP))"],
    ["the wrong fields", async () => reply({ merchant: "Third Wave Coffee" }), "receipt: not read (unusable reply (STOP))"],
    ["no answer", async () => Response.json({ promptFeedback: { blockReason: "SAFETY" } }), "receipt: not read (unusable reply (SAFETY))"],
    ["a network failure", async () => Promise.reject(new TypeError("fetch failed")), "receipt: not read (TypeError)"],
  ])("turns %s into a clear message, and logs nothing from the receipt", async (_what, answer, logged) => {
    gemini.mockImplementation(answer);
    expect(await scan()).toEqual({
      status: 502,
      data: { error: "Couldn't read that file. Try again, or enter the details by hand." },
    });
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(log.mock.calls).toEqual([[logged]]);
    expect(db.scans).toMatchObject([{ ok: false }]);
  });

  it("gives up after 30 seconds", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(AbortSignal.abort());
    gemini.mockImplementation(async (_url, init) => init!.signal!.throwIfAborted() as never);
    expect((await scan()).status).toBe(504);
    expect(timeout).toHaveBeenCalledWith(30_000);
    timeout.mockRestore();
  });

  it("stops when the person cancels", async () => {
    const cancel = new AbortController();
    gemini.mockImplementation(async (_url, init) => {
      cancel.abort();
      return init!.signal!.throwIfAborted() as never;
    });
    expect((await scan({ signal: cancel.signal })).status).toBe(499);
    expect(log).not.toHaveBeenCalled();
    expect(db.scans).toMatchObject([{ ok: false }]);
  });
});

describe("the daily cap (AC18)", () => {
  it("stops after RECEIPT_DAILY_LIMIT scans", async () => {
    vi.stubEnv("RECEIPT_DAILY_LIMIT", "1");
    expect((await scan()).status).toBe(200);
    expect(await scan()).toEqual({
      status: 429,
      data: { error: "You've reached the limit for reading receipts (1 in 24 hours). Enter the details by hand." },
    });
    expect(gemini).toHaveBeenCalledTimes(1);
    expect(db.scans).toHaveLength(1);
  });

  it("counts failed scans, but not other people's or ones over 24 hours old", async () => {
    vi.stubEnv("RECEIPT_DAILY_LIMIT", "2");
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
    db.scans = [
      { id: "a", userId: "asha", model: "m", ok: true, createdAt: hoursAgo(25) },
      { id: "b", userId: "ben", model: "m", ok: true, createdAt: hoursAgo(1) },
      { id: "c", userId: "asha", model: "m", ok: false, createdAt: hoursAgo(23) },
    ];
    expect((await scan()).status).toBe(200);
    expect((await scan()).status).toBe(429);
  });

  it("never lets scans sent at the same time go over", async () => {
    vi.stubEnv("RECEIPT_DAILY_LIMIT", "3");
    await Promise.all(Array.from({ length: 10 }, () => scan()));
    expect(gemini.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("falls back to 30 when the setting isn't a number", async () => {
    vi.stubEnv("RECEIPT_DAILY_LIMIT", "lots");
    db.scans = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, userId: "asha", model: "m", ok: true, createdAt: new Date() }));
    const { status, data } = await scan();
    expect(status).toBe(429);
    expect(data.error).toContain("30 in 24 hours");
  });
});
