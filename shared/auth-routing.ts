export type AppRole = "user" | "creator" | "admin";

export function getRoleHomePath(role: string | null | undefined): string {
  switch (role) {
    case "admin":
      return "/admin";
    case "creator":
      return "/creator-dashboard";
    default:
      return "/user-dashboard";
  }
}
