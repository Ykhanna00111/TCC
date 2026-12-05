import type { AppRole } from "@shared/auth-routing";

export type RouteAccess =
  | "public"
  | "authenticated"
  | "user"
  | "creator"
  | "creator-only"
  | "admin"
  | "not-found";

const publicPaths = new Set([
  "/",
  "/login",
  "/register",
  "/about",
  "/privacy",
  "/terms",
  "/jobs",
  "/courses",
  "/events",
  "/articles",
  "/news",
  "/content",
  "/professionals",
  "/organizations",
]);

const authenticatedPaths = new Set([
  "/dashboard",
  "/dashboard/user",
  "/dashboard/creator",
  "/dashboard/admin",
  "/profile",
  "/professional-profile",
  "/my-applications",
  "/employer/dashboard",
  "/employer/opportunities/new",
  "/create-job",
  "/create-content",
  "/create-event",
]);

const userPaths = new Set(["/user-dashboard"]);

const creatorOnlyPaths = new Set([
  "/creator-dashboard",
  "/creator-profile",
  "/content-status",
]);

const creatorPaths = new Set([
  "/create-course",
  "/my-content",
]);

const adminPaths = new Set(["/admin", "/admin/announcements", "/admin/organization-evidence"]);

function normalizePath(path: string): string {
  const pathname = path.split(/[?#]/, 1)[0] || "/";
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

export function getRouteAccess(path: string): RouteAccess {
  const pathname = normalizePath(path);

  if (publicPaths.has(pathname)) return "public";
  if (/^\/(jobs|courses|events|content)\/\d+$/.test(pathname)) return "public";
  if (/^\/jobs\/\d+\/apply$/.test(pathname)) return "authenticated";
  if (/^\/professionals\/[^/]+$/.test(pathname)) return "public";
  if (/^\/organizations\/[^/]+$/.test(pathname)) return "public";
  if (/^\/employer\/organizations\/[^/]+\/(profile|members)$/.test(pathname)) return "authenticated";
  if (/^\/employer\/opportunities\/\d+\/(edit|applications)$/.test(pathname)) return "authenticated";
  if (authenticatedPaths.has(pathname)) return "authenticated";
  if (userPaths.has(pathname)) return "user";
  if (creatorOnlyPaths.has(pathname)) return "creator-only";
  if (creatorPaths.has(pathname)) return "creator";
  if (adminPaths.has(pathname)) return "admin";

  return "not-found";
}

export function canAccessRoute(
  access: RouteAccess,
  role: AppRole | string | null | undefined,
): boolean {
  switch (access) {
    case "public":
    case "not-found":
      return true;
    case "authenticated":
      return role === "user" || role === "creator" || role === "admin";
    case "user":
      return role === "user";
    case "creator":
      return role === "creator" || role === "admin";
    case "creator-only":
      return role === "creator";
    case "admin":
      return role === "admin";
  }
}
