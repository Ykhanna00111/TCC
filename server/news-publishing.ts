import { DEFAULT_NEWS_IS_PUBLISHED } from "@shared/schema";

export function decideNewsPublication(
  role: string | null | undefined,
  requestedPublication: unknown,
): { authorized: boolean; isPublished: boolean } {
  const isExplicitlyPublished = requestedPublication === true;
  const authorized = !isExplicitlyPublished || role === "admin";

  return {
    authorized,
    isPublished: authorized && role === "admin" && isExplicitlyPublished
      ? true
      : DEFAULT_NEWS_IS_PUBLISHED,
  };
}
