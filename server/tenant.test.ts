import { describe, expect, it } from "vitest";
import { isPrimaryManager, managerTenantId } from "./tenant";

describe("tenant helpers", () => {
  it("mantém o gestor principal fora de um tenant restrito", () => {
    const user = { id: 1, role: "admin" as const, managerId: null, isPrimary: true };
    expect(isPrimaryManager(user)).toBe(true);
    expect(managerTenantId(user)).toBe(1);
  });

  it("usa o próprio id como tenant para um gestor adicional", () => {
    const user = { id: 12, role: "admin" as const, managerId: 12, isPrimary: false };
    expect(isPrimaryManager(user)).toBe(false);
    expect(managerTenantId(user)).toBe(12);
  });

  it("mantém o técnico dentro do tenant do gestor responsável", () => {
    const user = { id: 31, role: "user" as const, managerId: 12, isPrimary: false };
    expect(isPrimaryManager(user)).toBe(false);
    expect(managerTenantId(user)).toBe(12);
  });

  it("faz o gestor principal e seus técnicos compartilharem o mesmo tenant de configurações", () => {
    const manager = { id: 90001, role: "admin" as const, managerId: null, isPrimary: true };
    const technician = { id: 960013, role: "user" as const, managerId: 90001, isPrimary: false };
    expect(managerTenantId(manager)).toBe(managerTenantId(technician));
    expect(managerTenantId(technician)).toBe(90001);
  });
});
