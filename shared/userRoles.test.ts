import { describe, expect, it } from "vitest";
import { isTechnicianRole, roleLabel } from "./userRoles";

describe("user roles", () => {
  it("classifies all non-manager profiles as operational", () => {
    expect(isTechnicianRole("user")).toBe(true);
    expect(isTechnicianRole("auxiliar_tecnico")).toBe(true);
    expect(isTechnicianRole("tecnico_infra")).toBe(true);
    expect(isTechnicianRole("admin")).toBe(false);
  });

  it("exposes the requested Portuguese labels", () => {
    expect(roleLabel("user")).toBe("Técnico");
    expect(roleLabel("auxiliar_tecnico")).toBe("Auxiliar Técnico");
    expect(roleLabel("tecnico_infra")).toBe("Técnico Infra");
    expect(roleLabel("admin")).toBe("Gestor");
  });
});

      
