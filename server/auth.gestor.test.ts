import { describe, expect, it } from "vitest";
import { hash } from "bcrypt";
import { verifyAdminPassword } from "./auth";

describe("verifyAdminPassword", () => {
  it("accepts a valid bcrypt password and rejects an incorrect one", async () => {
    const storedHash = await hash("example-password", 4);

    await expect(verifyAdminPassword("example-password", storedHash)).resolves.toBe(true);
    await expect(verifyAdminPassword("wrong-password", storedHash)).resolves.toBe(false);
  });

  it("keeps compatibility with legacy SHA-256 hashes", async () => {
    const legacyHash = "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8";

    await expect(verifyAdminPassword("password", legacyHash)).resolves.toBe(true);
    await expect(verifyAdminPassword("wrong-password", legacyHash)).resolves.toBe(false);
  });
});
