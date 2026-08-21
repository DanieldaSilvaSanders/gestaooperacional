import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));

vi.mock("./db", () => ({
  getDb: mocks.getDb,
  listRequests: vi.fn(async () => [{ id: 3, type: "epi", status: "pending" }]),
  getOverview: vi.fn(),
  listTools: vi.fn(),
  listVehicles: vi.fn(),
}));
vi.mock("./_core/notification", () => ({ notifyOwner: vi.fn().mockResolvedValue(true) }));
vi.mock("./storage", () => ({ storagePut: vi.fn() }));

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const user: NonNullable<TrpcContext["user"]> = {
  id: 4,
  openId: "requests-user",
  name: "Requests User",
  email: "requests@example.com",
  phone: null,
  role: "user",
  active: true,
  loginMethod: "oauth",
  managerId: 1,
  isPrimary: false,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};
const admin = { ...user, id: 1, role: "admin" as const, managerId: null, isPrimary: true };
const ctx = (currentUser: typeof user): TrpcContext => ({ user: currentUser, req: {} as any, res: {} as any });

describe("requests workflow", () => {
  it("creates a request with the authenticated technician", async () => {
    const values = vi.fn(async () => []);
    mocks.getDb.mockResolvedValue({ insert: vi.fn(() => ({ values })) });
    const caller = appRouter.createCaller(ctx(user));
    await caller.requests.create({ type: "epi", reason: "Preciso trocar o equipamento" });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ type: "epi", technicianId: user.id, reason: "Preciso trocar o equipamento" }));
  });

  it("lists requests with advanced filters", async () => {
    const offset = vi.fn(async () => [{ id: 3, type: "epi", status: "pending" }]);
    const limit = vi.fn(() => ({ offset }));
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy, limit }));
    const leftJoinObj: any = {};
    leftJoinObj.leftJoin = vi.fn(() => leftJoinObj);
    leftJoinObj.orderBy = orderBy;
    leftJoinObj.where = where;
    leftJoinObj.limit = limit;
    const leftJoin = vi.fn(() => leftJoinObj);
    const from = vi.fn(() => ({ leftJoin, where }));
    mocks.getDb.mockResolvedValue({
      select: vi.fn(() => ({ from })),
    });
    const caller = appRouter.createCaller(ctx(admin));
    const result = await caller.requests.list({ search: "EPI", status: "pending", type: "epi" });
    expect(result.items).toEqual([{ id: 3, type: "epi", status: "pending", photoUrls: [] }]);
  });

  it("lista as solicitações do técnico autenticado para a nova área de acompanhamento", async () => {
    const offset = vi.fn(async () => [{ id: 7, type: "tool", status: "review", technicianId: user.id }]);
    const limit = vi.fn(() => ({ offset }));
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy, limit }));
    const leftJoinObj: any = {};
    leftJoinObj.leftJoin = vi.fn(() => leftJoinObj);
    leftJoinObj.orderBy = orderBy;
    leftJoinObj.where = where;
    leftJoinObj.limit = limit;
    const leftJoin = vi.fn(() => leftJoinObj);
    const from = vi.fn(() => ({ leftJoin, where }));
    mocks.getDb.mockResolvedValue({ select: vi.fn(() => ({ from })) });

    const caller = appRouter.createCaller(ctx(user));
    const result = await caller.requests.list({ status: "all", type: "all", page: 1, pageSize: 50 });

    expect(result.items).toEqual([{ id: 7, type: "tool", status: "review", technicianId: user.id, photoUrls: [] }]);
    expect(where).toHaveBeenCalled();
  });

  it("entrega URLs same-origin canônicas das fotos anexadas ao técnico", async () => {
    const offset = vi.fn(async () => [{
      id: 8,
      type: "tool",
      status: "review",
      technicianId: user.id,
      reason: "Deu problema [Foto: /manus-storage/1200010/tool/foto.png] [Foto: storage/1200010/tool/foto.jpg]",
    }]);
    const limit = vi.fn(() => ({ offset }));
    const orderBy = vi.fn(() => ({ limit }));
    const where = vi.fn(() => ({ orderBy, limit }));
    const leftJoinObj: any = {};
    leftJoinObj.leftJoin = vi.fn(() => leftJoinObj);
    leftJoinObj.orderBy = orderBy;
    leftJoinObj.where = where;
    leftJoinObj.limit = limit;
    const leftJoin = vi.fn(() => leftJoinObj);
    const from = vi.fn(() => ({ leftJoin, where }));
    mocks.getDb.mockResolvedValue({ select: vi.fn(() => ({ from })) });
    const caller = appRouter.createCaller(ctx(user));
    const result = await caller.requests.list({ status: "all", type: "all", page: 1, pageSize: 50 });

    expect(result.items[0]).toEqual(expect.objectContaining({
      photoUrls: ["/manus-storage/1200010/tool/foto.png", "/manus-storage/1200010/tool/foto.jpg"],
    }));
  });

  it("updates a request and persists the manager response", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const limit = vi.fn(async () => [{ id: 3, type: "epi", maintenanceId: null }]);
    mocks.getDb.mockResolvedValue({
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit })) })) })),
      update: vi.fn(() => ({ set })),
    });
    const caller = appRouter.createCaller(ctx(admin));
    await caller.requests.updateStatus({ id: 3, status: "approved", responseNote: "Liberado pelo gestor" });
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "approved",
        resolutionDestination: null,
        responseNote: "Liberado pelo gestor",
        resolvedAt: expect.any(Date),
      })
    );
  });
});


describe("stock state transitions", () => {
  it("moves an EPI to maintenance, unassigns it and writes an audit log", async () => {
    const request = { id: 8, type: "epi", itemType: "epi", itemId: 14, technicianId: 4, maintenanceId: null };
    const item = { note: "Observação original" };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [item]) })) })) });
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const values = vi.fn(async () => []);
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })), insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(admin));
    await caller.requests.updateStatus({ id: 8, status: "approved", resolutionDestination: "manutencao", responseNote: "Enviar para reparo" });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: "approved", resolutionDestination: "manutencao" }));
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ technicianId: 0, status: "Manutenção", note: expect.stringContaining("Enviar para reparo") }));
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ itemType: "epi", itemId: 14, action: "Aprovado e movido para Manutenção" }));
  });

  it("reclassifies a tool without assigning it to a technician", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const values = vi.fn(async () => []);
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ publicNote: null }]) })) })) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })), insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(admin));
    await caller.tools.setStockState({ id: 22, state: "Descarte" });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ technicianId: 0, condition: "Descarte" }));
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ itemType: "tool", itemId: 22, action: expect.stringContaining("Descarte") }));
  });
});



describe("tool request workflow", () => {
  it("creates a tool request with itemType and itemId", async () => {
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 22, technicianId: user.id }]) })) })) }));
    const values = vi.fn(async () => []);
    mocks.getDb.mockResolvedValue({ select, insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(user));
    await caller.tools.requestSwap({ toolId: 22, reason: "Cabo danificado" });

    expect(values).toHaveBeenCalledWith(expect.objectContaining({ type: "tool", itemType: "tool", itemId: 22, technicianId: user.id, reason: "Cabo danificado" }));
  });
});


describe("complete stock state cycle", () => {
  it("supports Disponível, Manutenção and Descarte for tools", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const values = vi.fn(async () => []);
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 31, publicNote: null }]) })) })) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })), insert: vi.fn(() => ({ values })) });
    const caller = appRouter.createCaller(ctx(admin));

    await caller.tools.setStockState({ id: 31, state: "Disponível" });
    await caller.tools.setStockState({ id: 31, state: "Manutenção" });
    await caller.tools.setStockState({ id: 31, state: "Descarte" });

    expect(set).toHaveBeenNthCalledWith(1, expect.objectContaining({ technicianId: 0, condition: "Disponível" }));
    expect(set).toHaveBeenNthCalledWith(2, expect.objectContaining({ technicianId: 0, condition: "Manutenção" }));
    expect(set).toHaveBeenNthCalledWith(3, expect.objectContaining({ technicianId: 0, condition: "Descarte" }));
    expect(values).toHaveBeenCalledTimes(3);
  });

  it("supports Disponível, Manutenção and Descarte for EPIs", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const values = vi.fn(async () => []);
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 32, note: null }]) })) })) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })), insert: vi.fn(() => ({ values })) });
    const caller = appRouter.createCaller(ctx(admin));

    await caller.epis.setStockState({ id: 32, state: "Disponível" });
    await caller.epis.setStockState({ id: 32, state: "Manutenção" });
    await caller.epis.setStockState({ id: 32, state: "Descarte" });

    expect(set).toHaveBeenNthCalledWith(1, expect.objectContaining({ technicianId: 0, status: "Disponível" }));
    expect(set).toHaveBeenNthCalledWith(2, expect.objectContaining({ technicianId: 0, status: "Manutenção" }));
    expect(set).toHaveBeenNthCalledWith(3, expect.objectContaining({ technicianId: 0, status: "Descarte" }));
    expect(values).toHaveBeenCalledTimes(3);
  });
});


describe("return item to technician workflow", () => {
  it("returns a maintenance tool to an active technician and writes an audit log", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const values = vi.fn(async () => []);
    const currentTool = { id: 41, condition: "Manutenção", publicNote: "Aguardando reparo" };
    const technician = { id: user.id, role: "user", active: true };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [technician]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [currentTool]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [technician]) })) })) });
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })), insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(admin));
    await caller.tools.returnToTechnician({ id: 41, technicianId: user.id, note: "Reparo concluído" });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ technicianId: user.id, condition: "Em uso", publicNote: expect.stringContaining("Retornado ao técnico") }));
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ itemType: "tool", itemId: 41, technicianId: user.id, action: "Retornado ao técnico", note: "Reparo concluído" }));
  });

  it("returns a discarded EPI to an active technician and writes an audit log", async () => {
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const values = vi.fn(async () => []);
    const currentEpi = { id: 42, status: "Descarte", note: "Aprovado para descarte" };
    const technician = { id: user.id, role: "user", active: true };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [technician]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [currentEpi]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [technician]) })) })) });
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })), insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(admin));
    await caller.epis.returnToTechnician({ id: 42, technicianId: user.id, note: "Substituição autorizada" });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ technicianId: user.id, status: "Em uso", note: expect.stringContaining("Retornado ao técnico") }));
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ itemType: "epi", itemId: 42, technicianId: user.id, action: "Retornado ao técnico", note: "Substituição autorizada" }));
  });
});


describe("on-call swap workflow", () => {
  it("creates a linked on-call swap request with the schedule id", async () => {
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 66, technicianId: user.id }]) })) })) }));
    const values = vi.fn(async () => []);
    mocks.getDb.mockResolvedValue({ select, insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(user));
    await caller.onCall.requestSwap({
      onCallId: 66,
      mode: "swap",
      reason: "Não poderei cumprir a escala",
      targetDate: "2026-08-14",
      swapWithTechnicianId: 9,
    });

    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      type: "oncall",
      itemType: "oncall",
      itemId: 66,
      technicianId: user.id,
      targetDate: new Date("2026-08-14T12:00:00.000Z"),
      swapWithTechnicianId: 9,
    }));
  });

  it("creates a cancellation request without a target date or replacement technician", async () => {
    const item = { id: 66, technicianId: user.id };
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [item]) })) })) }));
    const values = vi.fn(async () => []);
    mocks.getDb.mockResolvedValue({ select, insert: vi.fn(() => ({ values })) });

    const caller = appRouter.createCaller(ctx(user));
    await caller.onCall.requestSwap({ onCallId: 66, mode: "cancel", reason: "Não poderei cumprir o sobreaviso" });

    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      type: "oncall",
      itemType: "oncall",
      itemId: 66,
      technicianId: user.id,
      targetDate: null,
      swapWithTechnicianId: null,
    }));
  });

  it("rejects an inversion request without a selected technician", async () => {
    const item = { id: 66, technicianId: user.id };
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [item]) })) })) }));
    mocks.getDb.mockResolvedValue({ select });

    const caller = appRouter.createCaller(ctx(user));
    await expect(caller.onCall.requestSwap({ onCallId: 66, mode: "swap", reason: "Preciso inverter", targetDate: "2026-08-14" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: expect.stringContaining("Selecione a data e o técnico"),
    });
  });

  it("edits an owned pending on-call request and changes it to an inversion", async () => {
    const request = { id: 81, type: "oncall", itemId: 66, technicianId: user.id, status: "pending" };
    const sourceSchedule = { id: 66, technicianId: user.id, day: new Date("2026-08-12T00:00:00.000Z") };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [sourceSchedule]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 9, role: "user", active: true, managerId: 1 }]) })) })) });
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })) });

    const caller = appRouter.createCaller(ctx(user));
    await caller.onCall.updateSwapRequest({
      requestId: request.id,
      mode: "swap",
      reason: "  Preciso trocar a escala  ",
      targetDate: "2026-08-14",
      swapWithTechnicianId: 9,
    });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      reason: "Preciso trocar a escala",
      targetDate: new Date("2026-08-14T12:00:00.000Z"),
      swapWithTechnicianId: 9,
      updatedAt: expect.any(Date),
    }));
  });

  it("blocks editing an on-call request after it is no longer pending", async () => {
    const request = { id: 82, type: "oncall", itemId: 66, technicianId: user.id, status: "approved" };
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) }));
    const update = vi.fn();
    mocks.getDb.mockResolvedValue({ select, update });

    const caller = appRouter.createCaller(ctx(user));
    await expect(caller.onCall.updateSwapRequest({ requestId: request.id, mode: "cancel", reason: "Preciso corrigir" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Somente solicitações pendentes podem ser editadas.",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("edits a pending on-call request to cancel and clears inversion fields", async () => {
    const request = { id: 83, type: "oncall", itemId: 66, technicianId: user.id, status: "pending" };
    const sourceSchedule = { id: 66, technicianId: user.id, day: new Date("2026-08-12T00:00:00.000Z") };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [sourceSchedule]) })) })) });
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })) });

    const caller = appRouter.createCaller(ctx(user));
    await caller.onCall.updateSwapRequest({ requestId: request.id, mode: "cancel", reason: "Não poderei comparecer" });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      reason: "Não poderei comparecer",
      targetDate: null,
      swapWithTechnicianId: null,
    }));
  });

  it("approves an on-call swap and moves the source schedule to the requested day", async () => {
    const request = {
      id: 77,
      type: "oncall",
      itemType: "oncall",
      itemId: 66,
      technicianId: user.id,
      status: "pending",
      targetDate: new Date("2026-08-14T00:00:00.000Z"),
      swapWithTechnicianId: 9,
      maintenanceId: null,
    };
    const sourceSchedule = { id: 66, day: new Date("2026-08-12T00:00:00.000Z"), technicianId: user.id, notes: null };
    const targetSchedule = { id: 67, day: request.targetDate, technicianId: 9, notes: null };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [sourceSchedule]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(async () => [targetSchedule]) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(async () => []) })) });
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })) });

    const caller = appRouter.createCaller(ctx(admin));
    await caller.requests.updateStatus({ id: request.id, status: "approved" });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: "approved", resolutionDestination: null }));
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ technicianId: 9, notes: expect.stringContaining("Inversão de sobreaviso aprovada") }));
    expect(set).toHaveBeenCalledWith(expect.objectContaining({ technicianId: user.id, notes: expect.stringContaining("Inversão de sobreaviso aprovada") }));
  });

  it("approves an on-call cancellation by removing the source schedule", async () => {
    const request = { id: 76, type: "oncall", itemId: 66, technicianId: user.id, status: "pending", targetDate: null, swapWithTechnicianId: null, maintenanceId: null };
    const sourceSchedule = { id: 66, day: new Date("2026-08-12T00:00:00.000Z"), technicianId: user.id, notes: null };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [sourceSchedule]) })) })) });
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    const update = vi.fn(() => ({ set }));
    const removeWhere = vi.fn(async () => []);
    const db = { select, update, delete: vi.fn(() => ({ where: removeWhere })) };
    mocks.getDb.mockResolvedValue(db);

    const caller = appRouter.createCaller(ctx(admin));
    await caller.requests.updateStatus({ id: request.id, status: "approved", responseNote: "Cancelamento aprovado." });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ status: "approved" }));
    expect(removeWhere).toHaveBeenCalled();
  });

  it("blocks approval when the requested day already has two other schedules", async () => {
    const request = {
      id: 79,
      type: "oncall",
      itemId: 66,
      technicianId: user.id,
      status: "pending",
      targetDate: new Date("2026-08-14T00:00:00.000Z"),
      swapWithTechnicianId: 9,
      maintenanceId: null,
    };
    const sourceSchedule = { id: 66, day: new Date("2026-08-12T00:00:00.000Z"), technicianId: user.id, notes: null };
    const conflictingSchedules = [
      { id: 67, day: request.targetDate, technicianId: 9, notes: null },
      { id: 68, day: request.targetDate, technicianId: 10, notes: null },
    ];
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [sourceSchedule]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(async () => conflictingSchedules) })) });
    const update = vi.fn();
    mocks.getDb.mockResolvedValue({ select, update });

    const caller = appRouter.createCaller(ctx(admin));
    await expect(caller.requests.updateStatus({ id: request.id, status: "approved" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("já possui dois técnicos escalados"),
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects review as a decision for on-call swaps", async () => {
    const request = { id: 78, type: "oncall", itemId: 66, technicianId: user.id, status: "pending", maintenanceId: null };
    const limit = vi.fn(async () => [request]);
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit })) })) }));
    const update = vi.fn();
    mocks.getDb.mockResolvedValue({ select, update });

    const caller = appRouter.createCaller(ctx(admin));
    await expect(caller.requests.updateStatus({ id: request.id, status: "review" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(update).not.toHaveBeenCalled();
  });
});

describe("technician request editing", () => {
  it("edits an owned pending request and preserves canonical photo markers", async () => {
    const request = { id: 901, type: "tool", itemType: "tool", itemId: 22, technicianId: user.id, managerId: user.managerId, status: "pending", reason: "Descrição antiga [Foto: storage/1/tool/old.jpg]" };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ maxPhotosPerRequest: 2 }]) })) })) });
    const set = vi.fn(() => ({ where: vi.fn(async () => []) }));
    mocks.getDb.mockResolvedValue({ select, update: vi.fn(() => ({ set })) });

    const caller = appRouter.createCaller(ctx(user));
    await caller.requests.update({
      id: request.id,
      reason: "  Cabo danificado  ",
      photoUrls: ["/manus-storage/1/tool/updated.jpg", "storage/1/tool/second.png"],
    });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      reason: "Cabo danificado [Foto: /manus-storage/1/tool/updated.jpg] [Foto: /manus-storage/1/tool/second.png]",
      updatedAt: expect.any(Date),
    }));
  });

  it("blocks editing a request after the manager starts reviewing it", async () => {
    const request = { id: 902, type: "epi", itemType: "epi", itemId: 14, technicianId: user.id, managerId: user.managerId, status: "review", reason: "Não editar" };
    const select = vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) }));
    const update = vi.fn();
    mocks.getDb.mockResolvedValue({ select, update });

    const caller = appRouter.createCaller(ctx(user));
    await expect(caller.requests.update({ id: request.id, reason: "Tentativa" })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Somente solicitações pendentes podem ser editadas.",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("enforces the manager photo limit while editing", async () => {
    const request = { id: 903, type: "tool", itemType: "tool", itemId: 22, technicianId: user.id, managerId: user.managerId, status: "pending", reason: "Com foto" };
    const select = vi.fn()
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [request]) })) })) })
      .mockReturnValueOnce({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ maxPhotosPerRequest: 1 }]) })) })) });
    const update = vi.fn();
    mocks.getDb.mockResolvedValue({ select, update });

    const caller = appRouter.createCaller(ctx(user));
    await expect(caller.requests.update({
      id: request.id,
      reason: "Duas fotos",
      photoUrls: ["/manus-storage/1/tool/a.jpg", "/manus-storage/1/tool/b.jpg"],
    })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "O limite máximo configurado é de 1 fotos por solicitação.",
    });
    expect(update).not.toHaveBeenCalled();
  });
});
