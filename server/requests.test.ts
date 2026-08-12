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
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};
const admin = { ...user, id: 1, role: "admin" as const };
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
    expect(result.items).toEqual([{ id: 3, type: "epi", status: "pending" }]);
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
    expect(set).toHaveBeenCalledWith({ status: "approved", resolutionDestination: null, responseNote: "Liberado pelo gestor" });
  });
});
