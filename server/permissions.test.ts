import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function createAdminContext(): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "admin",
      name: "Admin",
      email: "admin@test.com",
      loginMethod: "manus",
      role: "admin",
      managerId: null,
      isPrimary: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: {} as any,
    res: {} as any,
  } as TrpcContext;
}

function createTechnicianContext(): TrpcContext {
  return {
    user: {
      id: 7,
      openId: "tech",
      name: "Técnico",
      email: "tech@test.com",
      loginMethod: "manus",
      role: "user",
      managerId: 1,
      isPrimary: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: {} as any,
    res: {} as any,
  } as TrpcContext;
}

describe("Request permissions", () => {
  it("blocks technicians from changing request status", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.requests.updateStatus({ id: 1, status: "approved" });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to access updateStatus procedure", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    
    // This will fail with database error, but permission check passes
    try {
      await caller.requests.updateStatus({ id: 999, status: "approved" });
    } catch (err: any) {
      // Should fail with database error, not FORBIDDEN
      expect(err.code).not.toBe("FORBIDDEN");
    }
  });
});

describe("Tools permissions", () => {
  it("blocks technicians from creating tools", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.tools.create({ technicianId: 7, name: "Ferramenta" });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to reach tool creation validation without writing", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.tools.create({ technicianId: 7, name: "x" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("blocks technicians from updating tools", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.tools.update({ id: 1, name: "Novo nome" });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("blocks technicians from deleting tools", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.tools.delete({ id: 1 });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to delete tools", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.tools.delete({ id: 999 });
    } catch (err: any) {
      // Should not be FORBIDDEN
      expect(err.code).not.toBe("FORBIDDEN");
    }
  });
});

describe("EPIs permissions", () => {
  it("blocks technicians from creating epis", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.epis.create({ technicianId: 7, name: "Capacete" });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to reach EPI creation validation without writing", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.epis.create({ technicianId: 7, name: "x" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("blocks technicians from deleting epis", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.epis.delete({ id: 1 });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to delete epis", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.epis.delete({ id: 999 });
    } catch (err: any) {
      expect(err.code).not.toBe("FORBIDDEN");
    }
  });
});

describe("Vehicles permissions", () => {
  it("blocks technicians from creating vehicles", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.vehicles.create({ technicianId: 7, plate: "ABC-1234", model: "Fiat" });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to reach vehicle creation validation without writing", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.vehicles.create({ technicianId: 7, plate: "x", model: "x" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("blocks technicians from updating vehicles", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.vehicles.update({ id: 1, plate: "XYZ-9999" });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("blocks technicians from deleting vehicles", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.vehicles.delete({ id: 1 });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to delete vehicles", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.vehicles.delete({ id: 999 });
    } catch (err: any) {
      expect(err.code).not.toBe("FORBIDDEN");
    }
  });
});

describe("OnCall permissions", () => {
  it("blocks technicians from creating schedules", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.onCall.create({ technicianId: 7, day: new Date().toISOString() });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to reach schedule creation validation without writing", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.onCall.create({ technicianId: 7, day: 123 as any })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("blocks technicians from updating schedules", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.onCall.update({ id: 1, day: new Date().toISOString() });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("blocks technicians from deleting schedules", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.onCall.delete({ id: 1 });
      expect.fail("Should have thrown FORBIDDEN");
    } catch (err: any) {
      expect(err.code).toBe("FORBIDDEN");
    }
  });

  it("allows admin to delete schedules", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    
    try {
      await caller.onCall.delete({ id: 999 });
    } catch (err: any) {
      expect(err.code).not.toBe("FORBIDDEN");
    }
  });
});

describe("Role-based access control", () => {
  it("admin user has role admin", () => {
    const ctx = createAdminContext();
    expect(ctx.user?.role).toBe("admin");
  });

  it("technician user has role user", () => {
    const ctx = createTechnicianContext();
    expect(ctx.user?.role).toBe("user");
  });

  it("admin user can access admin procedure validation without writing", async () => {
    const ctx = createAdminContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.tools.create({ technicianId: 1, name: "x" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("technician cannot access admin procedures", async () => {
    const ctx = createTechnicianContext();
    const caller = appRouter.createCaller(ctx);
    await expect(caller.tools.create({ technicianId: 1, name: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
