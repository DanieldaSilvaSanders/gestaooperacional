import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ notifyOwner: vi.fn(), getDb: vi.fn() }));

vi.mock("./_core/notification", () => ({ notifyOwner: mocks.notifyOwner }));
vi.mock("./db", () => ({
  getDb: mocks.getDb,
  upsertUser: vi.fn(),
  getUserByOpenId: vi.fn(),
  getOverview: vi.fn(),
  listTools: vi.fn(),
  listVehicles: vi.fn(),
  listRequests: vi.fn(),
}));

import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const context: TrpcContext = {
  user: { id: 7, openId: "tech-notify", name: "Técnico QA", email: "tech@example.com", loginMethod: "oauth", role: "user", phone: null, active: true, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
  req: {} as any,
  res: {} as any,
};

const adminContext: TrpcContext = {
  ...context,
  user: { ...context.user!, role: "admin" },
};

function insertDb() {
  return { insert: vi.fn(() => ({ values: vi.fn(async () => []) })) };
}

function updateDb() {
  return {
    select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ id: 8, type: "epi", maintenanceId: null }]) })) })) })),
    update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn(async () => []) })) })),
  };
}

function specificRouteDb() {
  return {
    select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => [{ technicianId: 7 }]) })) })) })),
    insert: vi.fn(() => ({ values: vi.fn(async (values: any) => values.vehicleId ? [{ insertId: 77 }] : []) })),
    update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn(async () => []) })) })),
  };
}

async function flushNotifications() {
  await new Promise(resolve => setTimeout(resolve, 0));
}

describe("automatic notifications", () => {
  beforeEach(() => {
    mocks.notifyOwner.mockReset();
    mocks.notifyOwner.mockResolvedValue(true);
    mocks.getDb.mockReset();
  });

  it("notifies the owner when a technician creates a request", async () => {
    mocks.getDb.mockResolvedValue(insertDb());
    const caller = appRouter.createCaller(context);
    await caller.requests.create({ type: "epi", reason: "Troca necessária" });
    await flushNotifications();
    expect(mocks.notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ title: "Nova solicitação operacional" }));
  });

  it.each([
    ["approved", "aprovada"],
    ["rejected", "recusada"],
    ["review", "colocada em análise"],
  ] as const)("notifies the owner when a request is %s", async (status, label) => {
    mocks.getDb.mockResolvedValue(updateDb());
    const caller = appRouter.createCaller(adminContext);
    await caller.requests.updateStatus({ id: 8, status, responseNote: label });
    await flushNotifications();
    expect(mocks.notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ title: "Solicitação atualizada", content: expect.stringContaining(label) }));
  });

  it("notifies from the specific maintenance, on-call and EPI request routes", async () => {
    mocks.getDb.mockResolvedValue(specificRouteDb());
    const caller = appRouter.createCaller(context);
    await caller.vehicles.createMaintenance({ vehicleId: 10, requestNote: "Falha no veículo" });
    await caller.onCall.requestSwap({ onCallId: 3, mode: "swap", reason: "Conflito de agenda", targetDate: "2026-08-15", swapWithTechnicianId: 8 });
    await caller.epis.requestSwap({ epiId: 11, reason: "Equipamento danificado" });
    await flushNotifications();
    expect(mocks.notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ title: "Nova solicitação de manutenção" }));
    expect(mocks.notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ title: "Nova solicitação de sobreaviso" }));
    expect(mocks.notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ title: "Nova solicitação de troca de EPI" }));
  });

  it.each([
    ["scheduleMaintenance", "Manutenção aprovada"],
    ["completeMaintenance", "Manutenção concluída"],
    ["rejectMaintenance", "Manutenção recusada"],
    ["reviewMaintenance", "Manutenção em análise"],
  ] as const)("notifies from %s", async (route, title) => {
    mocks.getDb.mockResolvedValue(specificRouteDb());
    const caller = appRouter.createCaller(adminContext);
    if (route === "scheduleMaintenance") {
      await caller.vehicles.scheduleMaintenance({ id: 77, scheduledAt: "2026-08-15T10:00", location: "Oficina", serviceDescription: "Revisão" });
    } else {
      await caller.vehicles[route]({ id: 77 });
    }
    await flushNotifications();
    expect(mocks.notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ title }));
  });
});
