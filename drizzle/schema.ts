import { boolean, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  login: varchar("login", { length: 120 }),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 40 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const adminCredentials = mysqlTable("adminCredentials", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  login: varchar("login", { length: 120 }),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const tools = mysqlTable("tools", {
  id: int("id").autoincrement().primaryKey(),
  technicianId: int("technicianId").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  serialNumber: varchar("serialNumber", { length: 100 }),
  condition: varchar("condition", { length: 80 }).default("Em uso").notNull(),
  publicNote: text("publicNote"),
  privateNote: text("privateNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const vehicles = mysqlTable("vehicles", {
  id: int("id").autoincrement().primaryKey(),
  technicianId: int("technicianId").notNull(),
  plate: varchar("plate", { length: 20 }).notNull(),
  model: varchar("model", { length: 120 }).notNull(),
  year: int("year"),
  accessToken: varchar("accessToken", { length: 80 }).notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const maintenances = mysqlTable("maintenances", {
  id: int("id").autoincrement().primaryKey(),
  vehicleId: int("vehicleId").notNull(),
  technicianId: int("technicianId").notNull(),
  status: mysqlEnum("status", ["pending", "scheduled", "completed", "rejected", "review"]).default("pending").notNull(),
  requestNote: text("requestNote"),
  scheduledAt: timestamp("scheduledAt"),
  location: varchar("location", { length: 180 }),
  serviceDescription: text("serviceDescription"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const onCall = mysqlTable("onCall", {
  id: int("id").autoincrement().primaryKey(),
  technicianId: int("technicianId").notNull(),
  day: timestamp("day").notNull(),
  shift: varchar("shift", { length: 80 }).default("Sobreaviso").notNull(),
  notes: text("notes"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const requests = mysqlTable("requests", {
  id: int("id").autoincrement().primaryKey(),
  type: mysqlEnum("type", ["oncall", "epi", "maintenance"]).notNull(),
  technicianId: int("technicianId").notNull(),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "review"]).default("pending").notNull(),
  reason: text("reason"),
  targetDate: timestamp("targetDate"),
  swapWithTechnicianId: int("swapWithTechnicianId"),
  maintenanceId: int("maintenanceId"),
  itemType: varchar("itemType", { length: 40 }),
  itemId: int("itemId"),
  resolutionDestination: varchar("resolutionDestination", { length: 80 }),
  responseNote: text("responseNote"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const epis = mysqlTable("epis", {
  id: int("id").autoincrement().primaryKey(),
  technicianId: int("technicianId").notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  status: varchar("status", { length: 80 }).default("Em uso").notNull(),
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const photos = mysqlTable("photos", {
  id: int("id").autoincrement().primaryKey(),
  entityType: varchar("entityType", { length: 40 }).notNull(),
  entityId: int("entityId").notNull(),
  url: text("url").notNull(),
  fileKey: text("fileKey").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const itemLogs = mysqlTable("itemLogs", {
  id: int("id").autoincrement().primaryKey(),
  itemType: varchar("itemType", { length: 40 }).notNull(), // "tool" | "vehicle" | "epi"
  itemId: int("itemId").notNull(),
  technicianId: int("technicianId"), // null if removed/unassigned
  action: varchar("action", { length: 50 }).notNull(), // "Atribuído" | "Retirado"
  note: text("note"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type AdminCredential = typeof adminCredentials.$inferSelect;
export type InsertAdminCredential = typeof adminCredentials.$inferInsert;
