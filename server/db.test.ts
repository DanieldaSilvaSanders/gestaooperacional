import { describe, expect, it } from "vitest";
import { getDb } from "./db";

describe("database test isolation", () => {
  it("does not open the operational database during Vitest", async () => {
    expect(process.env.NODE_ENV).toBe("test");
    await expect(getDb()).resolves.toBeNull();
  });
});
