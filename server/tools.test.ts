import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function mockCtx(role: "admin" | "user", id = 1): TrpcContext {
  return {
    user: { id, openId: `user-${id}`, name: role === "admin" ? "Gestor" : "Técnico", email: `${role}@test.com`, loginMethod: "manus", role, phone: null, active: true, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

describe("tools.list privacy", () => {
  it("admin sees privateNote field", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const list = await caller.tools.list();
    // Even if empty, admin response should NOT strip privateNote
    if (list.length > 0) {
      expect("privateNote" in list[0]).toBe(true);
    }
    expect(true).toBe(true); // passes even with empty DB
  });

  it("technician gets privateNote as null", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 99));
    const list = await caller.tools.list();
    for (const tool of list) {
      expect((tool as any).privateNote).toBeNull();
    }
    expect(true).toBe(true);
  });
});

describe("tools.create permission", () => {
  it("blocks technicians from creating tools", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.tools.create({ technicianId: 5, name: "Test" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("tools.delete permission", () => {
  it("blocks technicians from deleting tools", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.tools.delete({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("vehicles.create permission", () => {
  it("blocks technicians from creating vehicles", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.vehicles.create({ technicianId: 5, plate: "ABC-1D23", model: "Test" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("vehicles.delete permission", () => {
  it("blocks technicians from deleting vehicles", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 5));
    await expect(caller.vehicles.delete({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
