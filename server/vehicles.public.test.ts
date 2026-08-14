import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  storagePut: vi.fn(),
  storageGetSignedUrl: vi.fn(async (key) => `/manus-storage/${key}`),
  getDb: vi.fn(),
}));

vi.mock("./storage", () => ({ storagePut: mocks.storagePut, storageGetSignedUrl: mocks.storageGetSignedUrl }));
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
import { epis, maintenances, photos } from "../drizzle/schema";
import type { TrpcContext } from "./_core/context";

const publicContext: TrpcContext = { user: null, req: {} as any, res: {} as any };
const adminContext: TrpcContext = {
  user: { id: 1, openId: "admin-test", name: "Gestor", email: "admin@example.com", loginMethod: "gestor", role: "admin", active: true, phone: null, managerId: null, isPrimary: true, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
  req: {} as any,
  res: {} as any,
};

const maintenanceRow = { technicianId: 1 };
const epiRow = { technicianId: 1 };
const storedPhotos = [{ id: 42, entityType: "maintenance", entityId: 77, url: "/manus-storage/maintenance-42.png", fileKey: "maintenance-42.png", createdAt: new Date() }];

function createFakeDb(insertedPhotos: any[] = []) {
  const insertValues = vi.fn(async (values: any) => { insertedPhotos.push(values); return [{ insertId: 42 }]; });
  return {
    select: vi.fn(() => ({
      from: vi.fn((table) => ({
        where: vi.fn(() => ({
          limit: vi.fn(async () => (table === maintenances ? [maintenanceRow] : table === epis ? [epiRow] : [])),
          orderBy: vi.fn(async () => (table === photos ? storedPhotos : [])),
        })),
      })),
    })),
    insert: vi.fn(() => ({ values: insertValues })),
  };
}

describe("vehicles.publicByToken", () => {
  beforeEach(() => {
    mocks.getDb.mockReset();
    mocks.storagePut.mockReset();
    mocks.getDb.mockResolvedValue(createFakeDb());
  });
  it("rejects a token that does not match a vehicle", async () => {
    const caller = appRouter.createCaller(publicContext);
    await expect(caller.vehicles.publicByToken({ token: "token-inexistente" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects tokens shorter than the minimum length", async () => {
    const caller = appRouter.createCaller(publicContext);
    await expect(caller.vehicles.publicByToken({ token: "short" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects photo uploads for an entity that does not exist", async () => {
    mocks.getDb.mockResolvedValueOnce({
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => []) })) })) })),
    });
    const caller = appRouter.createCaller(adminContext);
    await expect(caller.photos.upload({ entityType: "vehicle", entityId: 999999, fileName: "photo.png", mimeType: "image/png", base64: "a".repeat(32) })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects photo uploads for a missing maintenance", async () => {
    mocks.getDb.mockResolvedValueOnce({
      select: vi.fn(() => ({ from: vi.fn(() => ({ where: vi.fn(() => ({ limit: vi.fn(async () => []) })) })) })),
    });
    const caller = appRouter.createCaller(adminContext);
    await expect(caller.photos.upload({ entityType: "maintenance", entityId: 999999, fileName: "maintenance.png", mimeType: "image/png", base64: "a".repeat(32) })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("uploads and lists a maintenance photo with a controlled storage/database", async () => {
    const insertedPhotos: any[] = [];
    const fakeDb = createFakeDb(insertedPhotos);
    mocks.getDb.mockResolvedValue(fakeDb);
    mocks.storagePut.mockResolvedValue({ key: "maintenance-42.png", url: "/manus-storage/maintenance-42.png" });

    const caller = appRouter.createCaller(adminContext);
    const upload = await caller.photos.upload({ entityType: "maintenance", entityId: 77, fileName: "maintenance.png", mimeType: "image/png", base64: "a".repeat(32) });
    const listed = await caller.photos.list({ entityType: "maintenance", entityId: 77 });

    expect(upload).toEqual({ success: true, url: "/manus-storage/maintenance-42.png" });
    expect(mocks.storagePut).toHaveBeenCalledOnce();
    expect(insertedPhotos[0]).toMatchObject({ entityType: "maintenance", entityId: 77, fileKey: "maintenance-42.png" });
    expect(listed).toEqual(storedPhotos);
  });

  it("uploads and lists an EPI photo with a controlled storage/database", async () => {
    const insertedPhotos: any[] = [];
    mocks.getDb.mockResolvedValue(createFakeDb(insertedPhotos));
    mocks.storagePut.mockResolvedValue({ key: "epi-88.png", url: "/manus-storage/epi-88.png" });

    const caller = appRouter.createCaller(adminContext);
    const upload = await caller.photos.upload({ entityType: "epi", entityId: 88, fileName: "epi.png", mimeType: "image/png", base64: "a".repeat(32) });
    const listed = await caller.photos.list({ entityType: "epi", entityId: 88 });

    expect(upload.success).toBe(true);
    expect(mocks.storagePut).toHaveBeenCalledOnce();
    expect(insertedPhotos[0]).toMatchObject({ entityType: "epi", entityId: 88, fileKey: "epi-88.png" });
    expect(listed).toEqual(storedPhotos);
  });

  it("normalizes the image/jpg MIME type before storing a JPEG upload", async () => {
    const insertedPhotos: any[] = [];
    mocks.getDb.mockResolvedValue(createFakeDb(insertedPhotos));
    mocks.storagePut.mockResolvedValue({ key: "epi-89.jpg", url: "/manus-storage/epi-89.jpg" });

    const caller = appRouter.createCaller(adminContext);
    await caller.photos.upload({ entityType: "epi", entityId: 88, fileName: "epi.jpg", mimeType: "image/jpg", base64: "a".repeat(32) });

    expect(mocks.storagePut).toHaveBeenCalledWith(expect.stringContaining("epi.jpg"), expect.any(Buffer), "image/jpeg");
  });
});
