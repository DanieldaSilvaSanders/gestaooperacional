import { describe, expect, it, vi } from "vitest";

const getDbMock = vi.hoisted(() => vi.fn());
vi.mock("./db", async (importOriginal) => {
  const original = await importOriginal<typeof import("./db")>();
  return { ...original, getDb: getDbMock };
});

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

  it("exclui definitivamente o técnico e devolve ferramentas, EPIs e veículo ao estoque", async () => {
    const userRecord = { id: 7, name: "Técnico Excluído", role: "user", managerId: 1 };
    const outerSelect = () => ({ from: () => ({ where: () => ({ limit: async () => [userRecord] }) }) });
    const assignedItems = [[{ id: 101 }], [{ id: 202 }], [{ id: 303 }]];
    let txSelectCount = 0;
    const txSelect = () => ({ from: () => ({ where: async () => assignedItems[txSelectCount++] ?? [] }) });
    const setCalls: any[] = [];
    const update = () => ({ set: (values: any) => { setCalls.push(values); return { where: async () => [] }; } });
    const insertValues = vi.fn(async () => []);
    const deleteWhere = vi.fn(async () => [{ affectedRows: 1 }]);
    const tx = {
      select: txSelect,
      update,
      insert: () => ({ values: insertValues }),
      delete: () => ({ where: deleteWhere }),
    };
    const transaction = vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx));
    const db = { select: outerSelect, transaction };
    getDbMock.mockResolvedValue(db);
    const caller = appRouter.createCaller(context("admin"));
    const result = await caller.users.delete({ id: 7 });

    expect(result).toEqual({ success: true });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(setCalls).toEqual([
      expect.objectContaining({ technicianId: null, status: "Disponível", condition: "Disponível" }),
      expect.objectContaining({ technicianId: null, status: "Disponível" }),
      expect.objectContaining({ technicianId: null }),
    ]);
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({ itemType: "tool", note: expect.stringContaining("Técnico Excluído") }));
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({ itemType: "epi", note: expect.stringContaining("Técnico Excluído") }));
    expect(insertValues).toHaveBeenCalledWith(expect.objectContaining({ itemType: "vehicle", note: expect.stringContaining("Técnico Excluído") }));
    expect(deleteWhere).toHaveBeenCalledTimes(2);
  });

});
