import { describe, expect, it } from "vitest";
import { formatDateOnly, toDateInputValue } from "./dateUtils";

describe("date-only formatting", () => {
  it("keeps a persisted UTC-noon date on the same calendar day", () => {
    const persisted = new Date("2026-08-10T12:00:00.000Z");
    expect(toDateInputValue(persisted)).toBe("2026-08-10");
    expect(formatDateOnly(persisted)).toBe("10/08/2026");
  });

  it("keeps legacy UTC-midnight records editable on their stored day", () => {
    const legacy = new Date("2026-08-10T00:00:00.000Z");
    expect(toDateInputValue(legacy)).toBe("2026-08-10");
    expect(formatDateOnly(legacy)).toBe("10/08/2026");
  });
});
