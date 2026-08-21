export const USER_ROLES = ["admin", "user", "auxiliar_tecnico", "tecnico_infra"] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type TechnicianRole = Exclude<UserRole, "admin">;

export const TECHNICIAN_ROLES = ["user", "auxiliar_tecnico", "tecnico_infra"] as const satisfies readonly TechnicianRole[];

export function isTechnicianRole(role: UserRole | null | undefined): role is TechnicianRole {
  return role !== undefined && role !== null && role !== "admin";
}

export function roleLabel(role: UserRole | null | undefined) {
  switch (role) {
    case "admin":
      return "Gestor";
    case "auxiliar_tecnico":
      return "Auxiliar Técnico";
    case "tecnico_infra":
      return "Técnico Infra";
    case "user":
      return "Técnico";
    default:
      return "Usuário";
  }
}

      
