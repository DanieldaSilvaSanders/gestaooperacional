import { and, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, User, users, tools, vehicles, maintenances, requests, epis, onCall } from "../drizzle/schema";
import { ENV } from "./_core/env";
import { isPrimaryManager, managerTenantId, resourceScope } from "./tenant";

let _db: ReturnType<typeof drizzle> | null = null;
export async function getDb() {
  // A suíte Vitest usa callers reais para validar permissões. Nunca permita que
  // esses testes abram a conexão operacional, pois mutações de teste poderiam
  // persistir veículos, ferramentas, EPIs ou outros registros do usuário.
  if (process.env.NODE_ENV === "test") return null;
  if (!_db && process.env.DATABASE_URL) { try { _db = drizzle(process.env.DATABASE_URL); } catch { _db = null; } }
  return _db;
}
export async function upsertUser(user: InsertUser): Promise<void> {
  const db = await getDb();
  if (!db) return;

  const values: InsertUser = {
    openId: user.openId,
    lastSignedIn: user.lastSignedIn ?? new Date(),
  };
  const updateSet: Partial<InsertUser> = { lastSignedIn: values.lastSignedIn };

  if (user.name !== undefined) {
    values.name = user.name;
    updateSet.name = user.name;
  }
  if (user.email !== undefined) {
    values.email = user.email;
    updateSet.email = user.email;
  }
  if (user.phone !== undefined) {
    values.phone = user.phone;
    updateSet.phone = user.phone;
  }
  if (user.loginMethod !== undefined) {
    values.loginMethod = user.loginMethod;
    updateSet.loginMethod = user.loginMethod;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (user.openId === ENV.ownerOpenId) {
    values.isPrimary = true;
    updateSet.isPrimary = true;
  }
  if (user.active !== undefined) {
    values.active = user.active;
    updateSet.active = user.active;
  }

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}
export async function getUserByOpenId(openId: string) { const db = await getDb(); if (!db) return undefined; const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1); return result[0]; }
const scoped = (user: User, managerColumn: any, technicianColumn?: any) => resourceScope(user, managerColumn, technicianColumn);
export async function getOverview(user: User) {
  const db = await getDb(); if (!db) return { tools: 0, vehicles: 0, maintenance: 0, requests: 0, epis: 0, onCall: 0, recent: [] as unknown[] };
  const [t, v, m, r, e, o] = await Promise.all([
    db.select({ count: sql<number>`count(*)` }).from(tools).where(scoped(user, tools.managerId, tools.technicianId)),
    db.select({ count: sql<number>`count(*)` }).from(vehicles).where(scoped(user, vehicles.managerId, vehicles.technicianId)),
    db.select({ count: sql<number>`count(*)` }).from(maintenances).where(scoped(user, maintenances.managerId, maintenances.technicianId)),
    db.select({ count: sql<number>`count(*)` }).from(requests).where(and(scoped(user, requests.managerId, requests.technicianId), eq(requests.status, "pending"))),
    db.select({ count: sql<number>`count(*)` }).from(epis).where(scoped(user, epis.managerId, epis.technicianId)),
    db.select({ count: sql<number>`count(*)` }).from(onCall).where(scoped(user, onCall.managerId, onCall.technicianId)),
  ]);
  return { tools: Number(t[0]?.count || 0), vehicles: Number(v[0]?.count || 0), maintenance: Number(m[0]?.count || 0), requests: Number(r[0]?.count || 0), epis: Number(e[0]?.count || 0), onCall: Number(o[0]?.count || 0), recent: [] as unknown[] };
}
export async function listTools(user: User) { const db = await getDb(); if (!db) return []; return db.select().from(tools).where(scoped(user, tools.managerId, tools.technicianId)).orderBy(desc(tools.createdAt)); }
export async function listVehicles(user: User) { const db = await getDb(); if (!db) return []; return db.select().from(vehicles).where(scoped(user, vehicles.managerId, vehicles.technicianId)).orderBy(desc(vehicles.createdAt)); }
export async function listRequests(user: User) { const db = await getDb(); if (!db) return []; return db.select().from(requests).where(scoped(user, requests.managerId, requests.technicianId)).orderBy(desc(requests.createdAt)); }
