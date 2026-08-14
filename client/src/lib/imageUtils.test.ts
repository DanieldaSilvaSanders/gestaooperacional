import { describe, expect, it } from "vitest";
import { IMAGE_FILE_ACCEPT, detectImageMimeType } from "./imageUtils";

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
});
