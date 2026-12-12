import { MAX_RECEIPT_BYTES, RECEIPT_TOO_LARGE } from "@/shared/receipt";

const LONG_EDGE = 2000;

/**
 * Gets a receipt ready to upload. A photo becomes a JPEG at most 2000px on its long edge, so it uploads quickly;
 * redrawing it also leaves out what the camera adds, like where it was taken. A PDF goes as it is.
 */
export async function prepareReceipt(file: File): Promise<File> {
  // Some systems don't know a PDF's type; the server checks what it really is.
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_RECEIPT_BYTES) throw new Error(RECEIPT_TOO_LARGE);
    return file;
  }
  let photo: ImageBitmap;
  try {
    photo = await createImageBitmap(file);
  } catch {
    // Not a picture, or one this browser can't open, like an iPhone's HEIC in Chrome.
    throw new Error("Can't open that file here. Use a JPEG, PNG or WebP photo, or a PDF.");
  }
  const scale = Math.min(1, LONG_EDGE / Math.max(photo.width, photo.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(photo.width * scale));
  canvas.height = Math.max(1, Math.round(photo.height * scale));
  const draw = canvas.getContext("2d")!;
  // JPEG has no transparency; without this, clear parts of a screenshot turn black.
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(photo, 0, 0, canvas.width, canvas.height);
  photo.close();
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!jpeg) throw new Error("Can't open that file here. Use a JPEG, PNG or WebP photo, or a PDF.");
  return new File([jpeg], "receipt.jpg", { type: "image/jpeg" });
}
