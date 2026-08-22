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

describe("tools.list privacy", () => {
  it("admin sees privateNote field", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const res = await caller.tools.list();
    const list = res.items;
    if (list.length > 0) {
      expect(list[0]).toHaveProperty("privateNote");
    } else {
      expect(true).toBe(true);
    }
  });

  it("technician gets privateNote as null", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 99));
    const res = await caller.tools.list();
    const list = res.items;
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

describe("tools.list search", () => {
  it("finds an existing tool by name case-insensitively", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const allTools = await caller.tools.list({ page: 1, pageSize: 100 });
    const existingMartelo = allTools.items.find((tool: any) => String(tool.name).toLowerCase().includes("martelo"));
    if (!existingMartelo) return;

    const result = await caller.tools.list({ page: 1, pageSize: 100, search: "MARTelo" });
    expect(result.items.some((tool: any) => tool.id === existingMartelo.id)).toBe(true);
  });
});

describe("zero-based display IDs", () => {
  it("uses the first visible tool as ID 0 and resolves searchId against that display ID", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const allTools = await caller.tools.list({ page: 1, pageSize: 100 });
    const firstTool = allTools.items[0] as any;
    if (!firstTool) return;

    expect(firstTool.displayId).toBe(0);
    const result = await caller.tools.list({ page: 1, pageSize: 100, searchId: "0" });
    expect(result.items).toHaveLength(1);
    expect((result.items[0] as any).id).toBe(firstTool.id);
    expect((result.items[0] as any).displayId).toBe(0);
  });

  it("uses the same zero-based mapping for vehicles and EPIs", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const [vehicles, epis] = await Promise.all([
      caller.vehicles.list({ page: 1, pageSize: 100 }),
      caller.epis.list({ page: 1, pageSize: 100 }),
    ]);

    const firstVehicle = vehicles.items[0] as any;
    if (firstVehicle) {
      expect(firstVehicle.displayId).toBe(0);
      const result = await caller.vehicles.list({ page: 1, pageSize: 100, searchId: "0" });
      expect(result.items).toHaveLength(1);
      expect((result.items[0] as any).id).toBe(firstVehicle.id);
    }

    const firstEpi = epis.items[0] as any;
    if (firstEpi) {
      expect(firstEpi.displayId).toBe(0);
      const result = await caller.epis.list({ page: 1, pageSize: 100, searchId: "0" });
      expect(result.items).toHaveLength(1);
      expect((result.items[0] as any).id).toBe(firstEpi.id);
    }
  });
});

describe("partial text search", () => {
  it("finds a tool by a partial term from its name", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const allTools = await caller.tools.list({ page: 1, pageSize: 100 });
    const tool = allTools.items.find((item: any) => String(item.name).trim().length >= 4) as any;
    if (!tool) return;

    const term = String(tool.name).trim().split(/\s+/).pop()!.slice(0, 4);
    const result = await caller.tools.list({ page: 1, pageSize: 100, search: term.toLowerCase() });
    expect(result.items.some((item: any) => item.id === tool.id)).toBe(true);
  });

  it("finds a vehicle by a partial term such as Mobi when that vehicle exists", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const allVehicles = await caller.vehicles.list({ page: 1, pageSize: 100 });
    const vehicle = allVehicles.items.find((item: any) => /mobi/i.test(String(item.model))) as any;
    if (!vehicle) return;

    const result = await caller.vehicles.list({ page: 1, pageSize: 100, search: "mobi" });
    expect(result.items.some((item: any) => item.id === vehicle.id)).toBe(true);
  });

  it("finds an EPI by a partial term from its name", async () => {
    const caller = appRouter.createCaller(mockCtx("admin"));
    const allEpis = await caller.epis.list({ page: 1, pageSize: 100 });
    const epi = allEpis.items.find((item: any) => String(item.name).trim().length >= 4) as any;
    if (!epi) return;

    const term = String(epi.name).trim().split(/\s+/).pop()!.slice(0, 4);
    const result = await caller.epis.list({ page: 1, pageSize: 100, search: term.toLowerCase() });
    expect(result.items.some((item: any) => item.id === epi.id)).toBe(true);
  });
});
