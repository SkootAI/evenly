export const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** The file plus the rest of the form around it. */
export const MAX_UPLOAD_BYTES = MAX_FILE_BYTES + 16 * 1024;
export const TOO_LARGE = "That file is too large. The limit is 5 MB.";

export type ReceiptFileType = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";

/** What a file really is, from its first bytes; the browser's type and the file name can be wrong. Null when it can't be read as a receipt. */
export function sniffType(bytes: Uint8Array): ReceiptFileType | null {
  const has = (offset: number, ...expected: number[]) => expected.every((b, i) => bytes[offset + i] === b);
  const text = (offset: number, s: string) => has(offset, ...Array.from(s, (c) => c.charCodeAt(0)));
  if (has(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (has(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (text(0, "RIFF") && text(8, "WEBP")) return "image/webp";
  if (text(0, "%PDF-")) return "application/pdf";
  return null;
}
