import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function mockCtx(role: "admin" | "user", id = 1): TrpcContext {
  return {
    user: { id, openId: `user-${id}`, name: role === "admin" ? "Gestor" : "Técnico", email: `${role}@test.com`, loginMethod: "manus", role, phone: null, managerId: role === "admin" ? null : 1, isPrimary: role === "admin", active: true, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

describe("onCall.create permission", () => {
  it("blocks technicians from creating schedules", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.onCall.create({ technicianId: 5, day: "2026-08-15" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("onCall.delete permission", () => {
  it("blocks technicians from deleting schedules", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.onCall.delete({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("onCall.update permission", () => {
  it("blocks technicians from updating schedules", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.onCall.update({ id: 1, shift: "Noturno" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("requests.updateStatus permission", () => {
  it("blocks technicians from changing request status", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.requests.updateStatus({ id: 1, status: "approved" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

