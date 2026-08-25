import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("./db", () => ({
  getDb: mocks.getDb,
  listRequests: vi.fn(async () => []),
  getOverview: vi.fn(async () => ({})),
  listTools: vi.fn(async () => []),
  listVehicles: vi.fn(async () => []),
}));
vi.mock("./_core/notification", () => ({ notifyOwner: vi.fn().mockResolvedValue(true) }));
vi.mock("./storage", () => ({ storagePut: vi.fn() }));

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const admin: NonNullable<TrpcContext["user"]> = {
  id: 1,
  openId: "observation-editing-admin",
  name: "Gestor",
  email: "gestor@observation-editing.test",
  phone: null,
  role: "admin",
  active: true,
  loginMethod: "gestor",
  managerId: null,
  isPrimary: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

const technician: NonNullable<TrpcContext["user"]> = {
  ...admin,
  id: 7,
  openId: "observation-editing-technician",
  name: "Técnico",
  email: "tecnico@observation-editing.test",
  role: "user",
  loginMethod: "tecnico",
  managerId: 1,
  isPrimary: false,
};

function ctx(user: NonNullable<TrpcContext["user"]>): TrpcContext {
  return { user, req: {} as any, res: {} as any };
}

function mockDb(item: Record<string, unknown>) {
  const limit = vi.fn(async () => [item]);
  const where = vi.fn(() => ({ limit }));
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  const updateValues = vi.fn();
  const updateWhere = vi.fn(async () => []);
  const set = vi.fn((values: Record<string, unknown>) => {
    updateValues(values);
    return { where: updateWhere };
  });
  const update = vi.fn(() => ({ set }));
  return { db: { select, update }, updateValues, updateWhere };
}

describe("edição explícita de observações", () => {
  beforeEach(() => mocks.getDb.mockReset());

  it("substitui e permite limpar a observação pública e privada de uma ferramenta", async () => {
    const mocked = mockDb({ id: 10, technicianId: 0 });
    mocks.getDb.mockResolvedValue(mocked.db);
    const caller = appRouter.createCaller(ctx(admin));

    await caller.tools.addObservation({ id: 10, publicNote: "Texto novo", privateNote: "Interno novo" });
    await caller.tools.addObservation({ id: 10, publicNote: "", privateNote: "" });

    expect(mocked.updateValues).toHaveBeenNthCalledWith(1, { publicNote: "Texto novo", privateNote: "Interno novo" });
    expect(mocked.updateValues).toHaveBeenNthCalledWith(2, { publicNote: null, privateNote: null });
  });

  it("substitui a observação do técnico sem anexar a mensagem anterior", async () => {
    const mocked = mockDb({ id: 11, technicianId: technician.id });
    mocks.getDb.mockResolvedValue(mocked.db);
    const caller = appRouter.createCaller(ctx(technician));

    await caller.tools.addObservation({ id: 11, technicianNote: "Mensagem atualizada" });

    expect(mocked.updateValues).toHaveBeenCalledWith({ technicianNote: "Mensagem atualizada" });
  });

  it("substitui a observação pública, privada e técnica de um veículo conforme o perfil", async () => {
    const adminDb = mockDb({ id: 20, technicianId: 0 });
    mocks.getDb.mockResolvedValue(adminDb.db);
    await appRouter.createCaller(ctx(admin)).vehicles.addNote({ id: 20, publicNote: "Estado atualizado", privateNote: "Controle interno" });
    await appRouter.createCaller(ctx(admin)).vehicles.addNote({ id: 20, publicNote: "", privateNote: "" });
    expect(adminDb.updateValues).toHaveBeenNthCalledWith(1, { publicNote: "Estado atualizado", notes: "Estado atualizado", privateNote: "Controle interno" });
    expect(adminDb.updateValues).toHaveBeenNthCalledWith(2, { publicNote: null, notes: null, privateNote: null });

    const technicianDb = mockDb({ id: 20, technicianId: technician.id });
    mocks.getDb.mockResolvedValue(technicianDb.db);
    await appRouter.createCaller(ctx(technician)).vehicles.addNote({ id: 20, technicianNote: "Relato novo" });
    expect(technicianDb.updateValues).toHaveBeenCalledWith({ technicianNote: "Relato novo" });
  });

  it("substitui as observações públicas e privadas de uma escala de sobreaviso", async () => {
    const mocked = mockDb({ id: 30, technicianId: 0 });
    mocks.getDb.mockResolvedValue(mocked.db);
    await appRouter.createCaller(ctx(admin)).onCall.addNote({ id: 30, publicNote: "Escala revisada", privateNote: "Nota restrita" });

    expect(mocked.updateValues).toHaveBeenCalledWith({ notes: "Escala revisada", publicNote: "Escala revisada", privateNote: "Nota restrita" });
  });

  it("substitui a observação pública e privada de um EPI sem acumular o conteúdo anterior", async () => {
    const mocked = mockDb({ id: 40, technicianId: 0, status: "Disponível" });
    mocks.getDb.mockResolvedValue(mocked.db);
    await appRouter.createCaller(ctx(admin)).epis.update({ id: 40, publicNote: "CA conferido", privateNote: "Uso interno" });

    expect(mocked.updateValues).toHaveBeenCalledWith({ publicNote: "CA conferido", note: "CA conferido", privateNote: "Uso interno" });
  });
});

