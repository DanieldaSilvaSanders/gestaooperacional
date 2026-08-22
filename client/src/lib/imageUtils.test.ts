import { describe, expect, it } from "vitest";
import { getImageFileName, IMAGE_FILE_ACCEPT, detectImageMimeType, processFilesForUpload } from "./imageUtils";

describe("image upload format detection", () => {
  it("normalizes the non-standard image/jpg MIME type to image/jpeg", () => {
    expect(detectImageMimeType({ type: "image/jpg", name: "foto.jpg" })).toBe("image/jpeg");
  });

  it("recognizes JPEG and PNG files when the browser omits the MIME type", () => {
    expect(detectImageMimeType({ type: "", name: "foto.jpeg" })).toBe("image/jpeg");
    expect(detectImageMimeType({ type: "", name: "foto.jpg" })).toBe("image/jpeg");
    expect(detectImageMimeType({ type: "", name: "foto.PNG" })).toBe("image/png");
  });

  it("advertises JPEG, JPG and PNG extensions in file inputs", () => {
    expect(IMAGE_FILE_ACCEPT).toContain(".jpg");
    expect(IMAGE_FILE_ACCEPT).toContain(".jpeg");
    expect(IMAGE_FILE_ACCEPT).toContain(".png");
  });

  it("extracts the readable file name from storage URLs and removes query strings", () => {
    expect(getImageFileName("/manus-storage/960013/tool/1787347683831-minha%20foto.jpg?retry=1", 0)).toBe("minha foto.jpg");
    expect(getImageFileName("https://cdn.example.com/uploads/foto.png#preview", 1)).toBe("foto.png");
  });

  it("uses a stable fallback name when the attachment has no usable path", () => {
    expect(getImageFileName("data:image/jpeg;base64,abc", 2)).toBe("foto_anexada_3.jpg");
    expect(getImageFileName(null, 0)).toBe("foto_anexada_1.jpg");
  });

  it("filters non-image files before starting the compression pipeline", async () => {
    const files = await processFilesForUpload([{ name: "documento.pdf", type: "application/pdf" } as File]);
    expect(files).toEqual([]);
  });
});
