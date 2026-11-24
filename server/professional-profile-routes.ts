import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { professionalProfileUpdateSchema } from "@shared/schema";
import { requireAuth } from "./auth-middleware";
import type { IStorage, ProfessionalProfileSearchFilters } from "./storage";
import {
  toOwnerProfessionalProfile,
  toPublicProfessionalProfile,
} from "./professional-profile-policy";

const safeSearchText = (maxLength: number) =>
  z.string().trim().max(maxLength).refine((value) => !value.includes("\0"), "Search filters contain invalid characters");

const professionalSearchQuerySchema = z.object({
  q: safeSearchText(100).optional(),
  skill: safeSearchText(80).optional(),
  specialization: safeSearchText(80).optional(),
  experienceLevel: z.enum(["entry", "early-career", "mid", "senior", "lead", "other"]).optional(),
  location: safeSearchText(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function createProfessionalProfileRouter(
  storage: Pick<
    IStorage,
    | "getProfessionalProfile"
    | "updateProfessionalProfile"
    | "getPublicProfessionalProfile"
    | "searchPublicProfessionalProfiles"
  >,
  authenticate: RequestHandler = requireAuth(),
) {
  const router = Router();
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  router.get("/professional-profile/me", authenticate, async (req, res) => {
    try {
      const userId = req.authUser?.id;
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      const profile = await storage.getProfessionalProfile(userId);
      return res.json({ profile: profile ? toOwnerProfessionalProfile(profile) : null });
    } catch (error) {
      console.error("Professional profile read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load professional profile" });
    }
  });

  router.patch("/professional-profile/me", authenticate, async (req, res) => {
    const parsed = professionalProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        message: "Validation failed",
        errors: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    try {
      const userId = req.authUser?.id;
      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      const profile = await storage.updateProfessionalProfile(userId, parsed.data);
      return res.json({ profile: toOwnerProfessionalProfile(profile) });
    } catch (error) {
      console.error("Professional profile update failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to save professional profile" });
    }
  });

  router.get("/professionals", async (req, res) => {
    const parsed = professionalSearchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid professional search filters" });
    }

    try {
      const { limit, ...filters } = parsed.data;
      const storageFilters: ProfessionalProfileSearchFilters = {
        limit,
        ...(filters.q ? { query: escapeLikePattern(filters.q) } : {}),
        ...(filters.skill ? { skill: filters.skill.toLowerCase() } : {}),
        ...(filters.specialization ? { specialization: escapeLikePattern(filters.specialization) } : {}),
        ...(filters.experienceLevel ? { experienceLevel: filters.experienceLevel } : {}),
        ...(filters.location ? { location: escapeLikePattern(filters.location) } : {}),
      };
      const profiles = await storage.searchPublicProfessionalProfiles(storageFilters);
      return res.json({
        profiles: profiles
          .map(toPublicProfessionalProfile)
          .filter((profile) => profile !== null),
      });
    } catch (error) {
      console.error("Public professional search failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to search professionals" });
    }
  });

  router.get("/professionals/:userId", async (req, res) => {
    const userId = z.string().min(1).max(128).safeParse(req.params.userId);
    if (!userId.success) return res.status(404).json({ message: "Professional profile not found" });

    try {
      const profile = await storage.getPublicProfessionalProfile(userId.data);
      const publicProfile = profile ? toPublicProfessionalProfile(profile) : null;
      if (!publicProfile) return res.status(404).json({ message: "Professional profile not found" });
      return res.json({ profile: publicProfile });
    } catch (error) {
      console.error("Public professional profile read failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      return res.status(500).json({ message: "Unable to load professional profile" });
    }
  });

  return router;
}
