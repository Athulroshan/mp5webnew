export const SUPERADMIN_EMAIL = "admin@mpss.com";

export const ROLES = {
  SUPERADMIN: "superadmin",
  ADMIN: "admin",
  INSPECTOR: "inspector",
} as const;

export type StaffRole = "superadmin" | "admin" | "inspector";

export const ASSIGNABLE_STAFF_ROLES: StaffRole[] = ["admin", "inspector"];

export function normalizeRole(role?: string | null): string {
  return (role || "user").trim().toLowerCase();
}

export function isSuperAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === ROLES.SUPERADMIN;
}

/** True for both ADMIN and SUPERADMIN */
export function isAdminRole(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === ROLES.ADMIN || r === ROLES.SUPERADMIN;
}

export function isInspectorRole(role?: string | null): boolean {
  const r = normalizeRole(role);
  return r === ROLES.INSPECTOR || r === "qa";
}

export function isStaffRole(role?: string | null): boolean {
  return isAdminRole(role) || isInspectorRole(role);
}

export function isProtectedSuperAdminAccount(
  email?: string | null,
  role?: string | null
): boolean {
  return (
    (email || "").trim().toLowerCase() === SUPERADMIN_EMAIL ||
    isSuperAdminRole(role)
  );
}

export function formatRoleBadgeLabel(role?: string | null): string {
  const r = normalizeRole(role);
  if (r === ROLES.SUPERADMIN) return "SUPERADMIN";
  if (r === ROLES.ADMIN) return "ADMIN";
  if (r === ROLES.INSPECTOR) return "INSPECTOR";
  return r.toUpperCase();
}

export function formatRoleTitle(role?: string | null): string {
  const r = normalizeRole(role);
  if (r === ROLES.SUPERADMIN) return "Super Admin";
  if (r === ROLES.ADMIN) return "Admin";
  if (r === ROLES.INSPECTOR || r === "qa") return "QA Inspector";
  return "User";
}
