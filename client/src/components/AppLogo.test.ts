import { afterEach, describe, expect, it, vi } from "vitest";
import { LOGO_STORAGE_KEY, readStoredLogo } from "./AppLogo";

const originalWindow = (globalThis as Record<string, unknown>).window;

afterEach(() => {
  if (originalWindow === undefined) {
    Reflect.deleteProperty(globalThis, "window");
  } else {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: originalWindow,
    });
  }
  vi.restoreAllMocks();
});

describe("AppLogo storage", () => {
  it("reads a configured logo from localStorage", () => {
    const getItem = vi.fn().mockReturnValue("data:image/png;base64,logo");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: { localStorage: { getItem } },
    });

    expect(readStoredLogo()).toBe("data:image/png;base64,logo");
    expect(getItem).toHaveBeenCalledWith(LOGO_STORAGE_KEY);
  });

  it("returns null when localStorage is unavailable or throws", () => {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: {
        localStorage: {
          getItem: vi.fn(() => {
            throw new Error("storage unavailable");
          }),
        },
      },
    });

    expect(readStoredLogo()).toBeNull();

    Reflect.deleteProperty(globalThis, "window");
    expect(readStoredLogo()).toBeNull();
  });
});
