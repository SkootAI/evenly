import { describe, expect, it } from "vitest";
import { sniffType } from "@/server/modules/receipts/receipts.files";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? Array.from(p, (c) => c.charCodeAt(0)) : p)));

describe("sniffType", () => {
  it("accepts JPEG, PNG, WebP and PDF by their first bytes", () => {
    expect(sniffType(bytes([0xff, 0xd8, 0xff, 0xe0], "..JFIF"))).toBe("image/jpeg");
    expect(sniffType(bytes([0xff, 0xd8, 0xff, 0xe1], "..Exif"))).toBe("image/jpeg");
    expect(sniffType(bytes([0x89], "PNG\r\n", [0x1a], "\n", [0, 0, 0, 13], "IHDR"))).toBe("image/png");
    expect(sniffType(bytes("RIFF", [0x24, 0, 0, 0], "WEBPVP8 "))).toBe("image/webp");
    expect(sniffType(bytes("%PDF-1.7\n"))).toBe("application/pdf");
  });

  it("rejects everything else", () => {
    expect(sniffType(bytes("GIF89a"))).toBeNull();
    expect(sniffType(bytes([0, 0, 0, 0x18], "ftypheic"))).toBeNull();
    expect(sniffType(bytes("RIFF", [0x24, 0, 0, 0], "WAVEfmt "))).toBeNull();
    expect(sniffType(bytes("<svg xmlns="))).toBeNull();
    expect(sniffType(bytes("PK", [3, 4]))).toBeNull();
    expect(sniffType(bytes("total: 340"))).toBeNull();
  });

  it("rejects empty and cut-off files", () => {
    expect(sniffType(bytes())).toBeNull();
    expect(sniffType(bytes([0xff, 0xd8]))).toBeNull();
    expect(sniffType(bytes("RIFF"))).toBeNull();
    expect(sniffType(bytes("%PDF"))).toBeNull();
  });
});
