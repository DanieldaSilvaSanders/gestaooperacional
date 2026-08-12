import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 255 }),
  role: mysqlEnum("role", ["admin", "user"]).default("user").notNull(),
  loginMethod: varchar("loginMethod", { length: 64 }).default("manus").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const adminCredentials = mysqlTable("admin_credentials", {
  id: int("id").autoincrement().primaryKey(),
  login: varchar("login", { length: 120 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const tools = mysqlTable("tools", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  status: varchar("status", { length: 80 }).default("Em uso").notNull(),
  technicianId: int("technicianId"),
  accessToken: varchar("accessToken", { length: 64 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const vehicles = mysqlTable("vehicles", {
  id: int("id").autoincrement().primaryKey(),
  plate: varchar("plate", { length: 32 }).notNull(),
  model: varchar("model", { length: 160 }).notNull(),
  year: int("year"),
  technicianId: int("technicianId"),
  accessToken: varchar("accessToken", { length: 64 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const maintenances = mysqlTable("maintenances", {
  id: int("id").autoincrement().primaryKey(),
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
  type: varchar("type", { length: 50 }).notNull(),
  reason: text("reason").notNull(),
  technicianId: int("technicianId").notNull(),
  status: varchar("status", { length: 50 }).default("pending").notNull(),
  targetDate: timestamp("targetDate"),
  swapWithTechnicianId: int("swapWithTechnicianId"),
  itemId: int("itemId"),
  resolutionDestination: varchar("resolutionDestination", { length: 50 }),
  responseNote: text("responseNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const epis = mysqlTable("epis", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  status: varchar("status", { length: 80 }).default("Em uso").notNull(),
  technicianId: int("technicianId"),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

export const photos = mysqlTable("photos", {
  id: int("id").autoincrement().primaryKey(),
  entityType: varchar("entityType", { length: 40 }).notNull(),
  entityId: int("entityId").notNull(),
  url: text("url").notNull(),
  fileKey: text("fileKey").notNull(),
  caption: text("caption"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const itemLogs = mysqlTable("itemLogs", {
  id: int("id").autoincrement().primaryKey(),
  itemType: varchar("itemType", { length: 40 }).notNull(),
  itemId: int("itemId").notNull(),
  technicianId: int("technicianId"),
  action: varchar("action", { length: 50 }).notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const onCall = mysqlTable("onCall", {
  id: int("id").autoincrement().primaryKey(),
  technicianId: int("technicianId").notNull(),
  startDate: timestamp("startDate").notNull(),
  endDate: timestamp("endDate").notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
