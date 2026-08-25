import { describe, expect, it, vi } from "vitest";
import type { UserRole } from "@shared/userRoles";

const getDbMock = vi.hoisted(() => vi.fn());
vi.mock("./db", async (importOriginal) => {
  const original = await importOriginal<typeof import("./db")>();
  return { ...original, getDb: getDbMock };
});

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function context(role: UserRole, overrides: Partial<TrpcContext["user"]> = {}): TrpcContext {
  const isAdmin = role === "admin";
  return {
    user: {
      id: isAdmin ? 1 : 7,
      openId: isAdmin ? "admin" : "tech",
      name: isAdmin ? "Gestor" : "Técnico",
      email: `${role}@test.com`,
      loginMethod: "manus",
      role,
      active: true,
      phone: null,
      managerId: isAdmin ? null : 1,
      isPrimary: isAdmin,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
      ...overrides,
    },
    req: {} as any,
    res: {} as any,
  };
}

describe("users administration permissions", () => {
  it("blocks operational users from creating users", async () => {
    for (const role of ["user", "auxiliar_tecnico", "tecnico_infra"] as const) {
      const caller = appRouter.createCaller(context(role));
      await expect(caller.users.create({ name: "Novo Técnico", email: "novo@test.com", role: "user" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
  });

  it("blocks operational users from editing users", async () => {
    const caller = appRouter.createCaller(context("auxiliar_tecnico"));
    await expect(caller.users.update({ id: 1, name: "Alterado" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("blocks operational users from removing users", async () => {
    const caller = appRouter.createCaller(context("tecnico_infra"));
    await expect(caller.users.delete({ id: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("blocks a secondary manager from creating another manager", async () => {
    const caller = appRouter.createCaller(context("admin", { id: 2, managerId: 2, isPrimary: false }));
    await expect(caller.users.create({ name: "Novo Gestor", email: "gestor@test.com", role: "admin", login: "novo-gestor", password: "senha123" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects invalid email before database access", async () => {
    const caller = appRouter.createCaller(context("admin"));
    await expect(caller.users.create({ name: "Novo Técnico", email: "email-invalido", role: "user" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("accepts Auxiliar Técnico and Técnico Infra in the create procedure", async () => {
    const insertValues = vi.fn(async () => [{ insertId: 900 }]);
    const db = {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }),
      insert: () => ({ values: insertValues }),
    };
    getDbMock.mockResolvedValue(db);
    const caller = appRouter.createCaller(context("admin"));

    for (const role of ["auxiliar_tecnico", "tecnico_infra"] as const) {
      await expect(caller.users.create({ name: "Profissional Operacional", email: `${role}@test.com`, role, password: "senha123", login: role })).resolves.toEqual({ success: true, id: 900 });
    }
  });

  it("promotes a technician to manager and transfers their personal scope", async () => {
    const userRecord = { id: 7, name: "Técnico Promovido", role: "tecnico_infra", managerId: 1, email: "infra@test.com", active: true };
    const outerSelect = () => ({ from: () => ({ where: () => ({ limit: async () => [userRecord] }) }) });
    const updateSets: any[] = [];
    const emptyRows: any[] & { limit?: () => Promise<any[]> } = [];
    emptyRows.limit = async () => [];
    const tx = {
      select: () => ({ from: () => ({ where: () => emptyRows }) }),
      update: () => ({ set: (values: any) => { updateSets.push(values); return { where: async () => [] }; } }),
      insert: () => ({ values: async () => [] }),
    };
    const transaction = vi.fn(async (callback: (value: typeof tx) => Promise<unknown>) => callback(tx));
    getDbMock.mockResolvedValue({ select: outerSelect, transaction });
    const caller = appRouter.createCaller(context("admin"));
    const result = await caller.users.update({ id: 7, role: "admin" });

    expect(result).toEqual({ success: true });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(updateSets).toContainEqual(expect.objectContaining({ role: "admin", managerId: null, isPrimary: false }));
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

  it.each(["user", "auxiliar_tecnico", "tecnico_infra"] as const)("permite que %s troque a própria senha", async (role) => {
    const { hash } = await import("bcrypt");
    const updates: any[] = [];
    const credential = { userId: 7, login: "tecnico", passwordHash: await hash("senha-atual", 4), plainPassword: "senha-atual" };
    const db = {
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [credential] }) }) }),
      transaction: async (callback: (tx: any) => Promise<unknown>) => callback({
        update: () => ({ set: (values: any) => { updates.push(values); return { where: async () => [{ affectedRows: 1 }] }; } }),
        insert: () => ({ values: async (values: any) => { updates.push({ audit: values }); return []; } }),
      }),
    };
    getDbMock.mockResolvedValue(db);
    const caller = appRouter.createCaller(context(role));

    await expect(caller.users.changeOwnPassword({ currentPassword: "senha-atual", newPassword: "senha-nova", confirmPassword: "senha-nova" })).resolves.toEqual({ success: true });
    expect(updates).toContainEqual(expect.objectContaining({ passwordHash: expect.stringMatching(/^\$2/), plainPassword: "senha-nova" }));
    expect(updates).toContainEqual(expect.objectContaining({ audit: expect.objectContaining({ action: "Senha alterada pelo próprio usuário", technicianId: 7 }) }));
  });

  it("recusa a troca de senha quando a senha atual está incorreta", async () => {
    const { hash } = await import("bcrypt");
    getDbMock.mockResolvedValue({
      select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ userId: 7, passwordHash: await hash("senha-correta", 4) }] }) }) }),
    });
    const caller = appRouter.createCaller(context("auxiliar_tecnico"));

    await expect(caller.users.changeOwnPassword({ currentPassword: "senha-errada", newPassword: "senha-nova", confirmPassword: "senha-nova" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("bloqueia gestores de usar a mutação destinada a perfis operacionais", async () => {
    const caller = appRouter.createCaller(context("admin"));
    await expect(caller.users.changeOwnPassword({ currentPassword: "qualquer", newPassword: "senha-nova", confirmPassword: "senha-nova" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("mantém a visualização protegida da senha nova pelo gestor", async () => {
    const { hash } = await import("bcrypt");
    const rows = [
      [{ userId: 1, passwordHash: await hash("senha-do-gestor", 4) }],
      [{ role: "user", isPrimary: false }],
      [{ id: 7 }],
      [{ userId: 7, plainPassword: "senha-nova" }],
    ];
    let selectCount = 0;
    getDbMock.mockResolvedValue({
      select: () => ({ from: () => ({ where: () => ({ limit: async () => rows[selectCount++] ?? [] }) }) }),
    });
    const caller = appRouter.createCaller(context("admin"));

    await expect(caller.users.revealPassword({ userId: 7, managerPassword: "senha-do-gestor" })).resolves.toMatchObject({ success: true, password: "senha-nova" });
  });

  it("permite ao gestor principal visualizar a senha de outro gestor", async () => {
    const { hash } = await import("bcrypt");
    const rows = [
      [{ userId: 1, passwordHash: await hash("senha-principal", 4) }],
      [{ role: "admin", isPrimary: false }],
      [{ id: 2 }],
      [{ userId: 2, plainPassword: "senha-do-gestor-secundario" }],
    ];
    let selectCount = 0;
    getDbMock.mockResolvedValue({
      select: () => ({ from: () => ({ where: () => ({ limit: async () => rows[selectCount++] ?? [] }) }) }),
    });
    const caller = appRouter.createCaller(context("admin"));

    await expect(caller.users.revealPassword({ userId: 2, managerPassword: "senha-principal" })).resolves.toMatchObject({
      success: true,
      password: "senha-do-gestor-secundario",
    });
  });

  it("bloqueia gestor secundário de visualizar a senha de outro gestor", async () => {
    const { hash } = await import("bcrypt");
    const rows = [
      [{ userId: 2, passwordHash: await hash("senha-secundaria", 4) }],
      [{ role: "admin", isPrimary: false }],
    ];
    let selectCount = 0;
    getDbMock.mockResolvedValue({
      select: () => ({ from: () => ({ where: () => ({ limit: async () => rows[selectCount++] ?? [] }) }) }),
    });
    const caller = appRouter.createCaller(context("admin", { id: 2, managerId: 2, isPrimary: false }));

    await expect(caller.users.revealPassword({ userId: 3, managerPassword: "senha-secundaria" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

      
