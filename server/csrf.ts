import type { Request, RequestHandler } from "express";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function hasSameOrigin(request: Pick<Request, "method" | "protocol" | "get">): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) {
    return true;
  }

  const requestHost = request.get("host");
  const source = request.get("origin") || request.get("referer");
  if (!requestHost || !source || source === "null") {
    return false;
  }

  try {
    const sourceUrl = new URL(source);
    const requestOrigin = new URL(`${request.protocol}://${requestHost}`);
    return (
      !sourceUrl.username &&
      !sourceUrl.password &&
      sourceUrl.origin === requestOrigin.origin
    );
  } catch {
    return false;
  }
}

export const enforceSameOrigin: RequestHandler = (req, res, next) => {
  if (!hasSameOrigin(req)) {
    return res.status(403).json({ message: "Cross-origin request rejected" });
  }
  next();
};
