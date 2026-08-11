import { createHash } from "node:crypto";
import { compare as comparePassword } from "bcrypt";

/**
 * Verifies a password against the formats used by the operational app.
 * New credentials use bcrypt; the SHA-256 branch keeps existing accounts
 * working until their credentials are rotated.
 */
export async function verifyAdminPassword(password: string, storedHash: string) {
  if (!password || !storedHash) return false;

  if (storedHash.startsWith("$2")) {
    return comparePassword(password, storedHash);
  }

  return createHash("sha256").update(password).digest("hex") === storedHash;
}
