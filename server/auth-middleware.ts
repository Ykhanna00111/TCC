import type { RequestHandler } from "express";
import type { User } from "@shared/schema";
import { clearSessionCookie } from "./session";

type UserLoader = (id: string) => Promise<User | undefined>;

export function loadCurrentUser(loadUser: UserLoader): RequestHandler {
  return async (req, res, next) => {
    const userId = req.session?.userId;
    if (!userId) {
      return next();
    }

    try {
      const user = await loadUser(userId);
      if (!user) {
        return req.session.destroy((error) => {
          if (error) return next(error);
          clearSessionCookie(res);
          next();
        });
      }

      req.authUser = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireAuth(): RequestHandler {
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    next();
  };
}

export function requireRole(
  allowedRoles: readonly string[],
  message: string,
): RequestHandler {
  return (req, res, next) => {
    if (!req.authUser) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (!hasRole(req.authUser, allowedRoles)) {
      return res.status(403).json({ message });
    }
    next();
  };
}

export function hasRole(
  user: Pick<User, "role"> | undefined,
  allowedRoles: readonly string[],
): boolean {
  return Boolean(user && allowedRoles.includes(user.role || ""));
}

export function canViewResource(
  user: Pick<User, "id" | "role"> | undefined,
  ownerId: string | null | undefined,
  isPubliclyVisible: boolean,
): boolean {
  return Boolean(
    isPubliclyVisible ||
      hasRole(user, ["admin"]) ||
      (user && ownerId && user.id === ownerId),
  );
}
