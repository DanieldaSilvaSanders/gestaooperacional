import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { users, tools, vehicles, epis, onCall } from "../drizzle/schema";

function mockCtx(role: "admin" | "user", id = 1): TrpcContext {
  return {
    user: {
      id,
      openId: `observations-${id}`,
      name: role === "admin" ? "Gestor" : "Técnico",
      email: `${role}@observations.test`,
      loginMethod: "manus",
      role,
      phone: null,
      managerId: role === "admin" ? null : 1,
      isPrimary: role === "admin",
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as any,
    res: { clearCookie: () => {} } as any,
  };
}

describe("observações públicas e privadas", () => {
  it("mantém os dois campos nas cinco entidades operacionais", () => {
    for (const table of [users, tools, vehicles, epis, onCall]) {
      expect(table).toHaveProperty("publicNote");
      expect(table).toHaveProperty("privateNote");
    }
  });

  it("mantém technicianNote separado nas entidades que recebem observações de técnicos", () => {
    for (const table of [tools, vehicles, epis, onCall]) {
      expect(table).toHaveProperty("technicianNote");
    }
    expect(users).not.toHaveProperty("technicianNote");
  });

  it("não devolve privateNote para utilizadores operacionais", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 99));
    const [toolResult, vehicleResult, epiResult, userResult] = await Promise.all([
      caller.tools.list({ page: 1, pageSize: 100 }),
      caller.vehicles.list({ page: 1, pageSize: 100 }),
      caller.epis.list({ page: 1, pageSize: 100 }),
      caller.users.list(),
    ]);

    for (const item of [...toolResult.items, ...vehicleResult.items, ...epiResult.items, ...userResult]) {
      expect((item as any).privateNote ?? null).toBeNull();
    }
  });

  it("não devolve privateNote no calendário para utilizadores operacionais", async () => {
    const caller = appRouter.createCaller(mockCtx("user", 99));
    const schedules = await caller.onCall.list();
    for (const schedule of schedules) {
      expect((schedule as any).privateNote ?? null).toBeNull();
    }
  });
});
