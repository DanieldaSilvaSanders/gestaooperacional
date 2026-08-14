import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function context(role: "admin" | "user"): TrpcContext {
  return {
    user: {
      id: role === "admin" ? 1 : 7,
      openId: role === "admin" ? "admin" : "tech",
      name: role === "admin" ? "Gestor" : "Técnico",
      email: `${role}@test.com`,
      loginMethod: "manus",
      role,
      active: true,
      phone: null,
      managerId: role === "admin" ? null : 1,
      isPrimary: role === "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: {} as any,
    res: {} as any,
  };
}

describe("users administration permissions", () => {
  it("blocks technicians from creating users", async () => {
    const caller = appRouter.createCaller(context("user"));
    await expect(caller.users.create({ name: "Novo Técnico", email: "novo@test.com", role: "user" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("blocks technicians from editing users", async () => {
    const caller = appRouter.createCaller(context("user"));
    await expect(caller.users.update({ id: 1, name: "Alterado" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("blocks technicians from removing users", async () => {
    const caller = appRouter.createCaller(context("user"));
    await expect(caller.users.delete({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects invalid email before database access", async () => {
    const caller = appRouter.createCaller(context("admin"));
    await expect(caller.users.create({ name: "Novo Técnico", email: "email-invalido", role: "user" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

});
