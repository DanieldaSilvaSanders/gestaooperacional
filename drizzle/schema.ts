import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, boolean } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 255 }),
  role: mysqlEnum("role", ["admin", "user", "auxiliar_tecnico", "tecnico_infra"]).default("user").notNull(),
  managerId: int("managerId"),
  isPrimary: boolean("isPrimary").default(false).notNull(),
  loginMethod: varchar("loginMethod", { length: 64 }).default("manus").notNull(),
  phone: varchar("phone", { length: 32 }),
  active: boolean("active").default(true).notNull(),
  publicNote: text("publicNote"),
  privateNote: text("privateNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const adminCredentials = mysqlTable("admin_credentials", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId"),
  login: varchar("login", { length: 120 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  plainPassword: varchar("plainPassword", { length: 255 }),
  email: varchar("email", { length: 255 }),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const tools = mysqlTable("tools", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  name: varchar("name", { length: 160 }).notNull(),
  serialNumber: varchar("serialNumber", { length: 100 }),
  status: varchar("status", { length: 80 }).default("Em uso").notNull(),
  condition: varchar("condition", { length: 100 }),
  technicianId: int("technicianId"),
  accessToken: varchar("accessToken", { length: 64 }).notNull(),
  notes: text("notes"),
  publicNote: text("publicNote"),
  privateNote: text("privateNote"),
  technicianNote: text("technicianNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const vehicles = mysqlTable("vehicles", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  plate: varchar("plate", { length: 32 }).notNull(),
  model: varchar("model", { length: 160 }).notNull(),
  year: int("year"),
  technicianId: int("technicianId"),
  accessToken: varchar("accessToken", { length: 64 }).notNull(),
  notes: text("notes"),
  publicNote: text("publicNote"),
  privateNote: text("privateNote"),
  technicianNote: text("technicianNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const maintenances = mysqlTable("maintenances", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  vehicleId: int("vehicleId").notNull(),
  technicianId: int("technicianId"),
  status: varchar("status", { length: 50 }).default("pending").notNull(),
  requestNote: text("requestNote").notNull(),
  scheduledAt: timestamp("scheduledAt"),
  location: varchar("location", { length: 255 }),
  serviceDescription: text("serviceDescription"),
  resolutionDestination: varchar("resolutionDestination", { length: 50 }),
  responseNote: text("responseNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const requests = mysqlTable("requests", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  type: mysqlEnum("type", ["oncall", "epi", "maintenance", "tool"]).notNull(),
  itemType: varchar("itemType", { length: 50 }),
  reason: text("reason").notNull(),
  technicianId: int("technicianId").notNull(),
  status: varchar("status", { length: 50 }).default("pending").notNull(),
  targetDate: timestamp("targetDate"),
  swapWithTechnicianId: int("swapWithTechnicianId"),
  itemId: int("itemId"),
  maintenanceId: int("maintenanceId"),
  resolutionDestination: varchar("resolutionDestination", { length: 50 }),
  responseNote: text("responseNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  reviewedAt: timestamp("reviewedAt"),
  resolvedAt: timestamp("resolvedAt"),
  returnedAt: timestamp("returnedAt"),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const epis = mysqlTable("epis", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  name: varchar("name", { length: 160 }).notNull(),
  caNumber: varchar("caNumber", { length: 64 }),
  status: varchar("status", { length: 80 }).default("Em uso").notNull(),
  technicianId: int("technicianId"),
  note: text("note"),
  publicNote: text("publicNote"),
  privateNote: text("privateNote"),
  technicianNote: text("technicianNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const photos = mysqlTable("photos", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  entityType: varchar("entityType", { length: 40 }).notNull(),
  entityId: int("entityId").notNull(),
  url: text("url").notNull(),
  fileKey: text("fileKey").notNull(),
  caption: text("caption"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const itemLogs = mysqlTable("itemLogs", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  itemType: varchar("itemType", { length: 40 }).notNull(),
  itemId: int("itemId").notNull(),
  technicianId: int("technicianId"),
  action: varchar("action", { length: 50 }).notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const onCall = mysqlTable("onCall", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  technicianId: int("technicianId").notNull(),
  day: timestamp("day").notNull(),
  shift: varchar("shift", { length: 80 }).default("Sobreaviso").notNull(),
  notes: text("notes"),
  publicNote: text("publicNote"),
  privateNote: text("privateNote"),
  technicianNote: text("technicianNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const appSettings = mysqlTable("appSettings", {
  id: int("id").autoincrement().primaryKey(),
  managerId: int("managerId"),
  maxPhotosPerRequest: int("maxPhotosPerRequest").default(3).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// Adicionar campos de linha do tempo de transições nas solicitações
// createdAt = criado / sugerido
// reviewedAt = partiu para análise
// resolvedAt = foi para manutenção / descarte / concluído
// returnedAt = voltou para o técnico
