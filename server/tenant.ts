import { and, eq, SQL } from "drizzle-orm";
import type { User } from "../drizzle/schema";

export function isPrimaryManager(user: Pick<User, "role" | "isPrimary">) {
  return user.role === "admin" && user.isPrimary === true;
}

export function managerTenantId(user: Pick<User, "id" | "role" | "managerId" | "isPrimary">) {
  return user.managerId ?? user.id;
}

export function managerScope(user: Pick<User, "id" | "role" | "managerId" | "isPrimary">, managerColumn: any): SQL | undefined {
  return isPrimaryManager(user) ? undefined : eq(managerColumn, managerTenantId(user));
}

export function resourceScope(
  user: Pick<User, "id" | "role" | "managerId" | "isPrimary">,
  managerColumn: any,
  technicianColumn?: any,
): SQL | undefined {
  if (isPrimaryManager(user)) return undefined;
  const managerFilter = eq(managerColumn, managerTenantId(user));
  if (user.role === "admin" || !technicianColumn) return managerFilter;
  return and(managerFilter, eq(technicianColumn, user.id));
}

export function teamScope(user: Pick<User, "id" | "role" | "managerId" | "isPrimary">, managerColumn: any) {
  return isPrimaryManager(user) ? undefined : eq(managerColumn, managerTenantId(user));
}
