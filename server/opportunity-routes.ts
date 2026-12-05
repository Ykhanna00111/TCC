import { Router, type RequestHandler } from "express";
import { z } from "zod";
import type {
  OpportunityInput,
  OpportunityApplication,
} from "@shared/schema";
import {
  organizationEvidenceStatuses,
  applicationNoteSchema,
  applicationStatusUpdateSchema,
  applicationSubmissionSchema,
  createOrganizationSchema,
  opportunityInputSchema,
  opportunityTransitionSchema,
  opportunityUpdateSchema,
} from "@shared/schema";
import type { ProfessionalProfileWithOwner } from "./storage";
import { requireAuth } from "./auth-middleware";
import { checkAuthRateLimits } from "./otp";
import type { OrganizationPermission } from "./organization-permissions";

type OpportunityStatus = "draft" | "published" | "paused" | "closed" | "archived";
type ApplicationStatus =
  | "submitted"
  | "under_review"
  | "shortlisted"
  | "interview"
  | "selected"
  | "rejected"
  | "withdrawn";
type SharedSection =
  | "identity"
  | "headline"
  | "bio"
  | "location"
  | "specialization"
  | "experienceLevel"
  | "skills"
  | "experience"
  | "education"
  | "certifications"
  | "projects"
  | "contactEmail";

export interface OpportunityRecord {
  id: number;
  organizationId: string;
  title: string;
  company: string;
  description: string;
  responsibilities: string;
  requirements: string;
  requiredSkills: string[];
  preferredSkills: string[];
  experienceRequirements: string;
  type: string;
  workType: string;
  level: string;
  location: string;
  salary: string | null;
  specialization: string | null;
  applicationDeadline: Date | null;
  applicationInstructions: string;
  publicationStatus: OpportunityStatus;
  moderationStatus: string;
  isActive: boolean;
  publishedAt: Date | null;
  organizationEvidenceStatus: typeof organizationEvidenceStatuses[number];
}

export interface ApplicationRecord extends OpportunityApplication {
  notes?: Array<{ id: number; body: string; createdAt: Date; authorUserId: string }>;
}

export interface OpportunityFilters {
  q?: string;
  skill?: string;
  specialization?: string;
  level?: string;
  type?: string;
  workType?: string;
  location?: string;
  organization?: string;
  sort: "newest" | "deadline" | "title";
  limit: number;
  offset: number;
}

export interface OpportunityStorage {
  createOrganization(userId: string, input: { name: string; website?: string }): Promise<unknown>;
  listEmployerOrganizations(userId: string): Promise<unknown[]>;
  createOpportunity(userId: string, organizationId: string, input: OpportunityInput): Promise<OpportunityRecord | undefined>;
  updateOpportunity(userId: string, id: number, input: Partial<OpportunityInput>): Promise<OpportunityRecord | undefined>;
  transitionOpportunity(userId: string, id: number, status: OpportunityStatus): Promise<OpportunityRecord | undefined>;
  listEmployerOpportunities(userId: string, organizationId?: string): Promise<OpportunityRecord[]>;
  searchPublicOpportunities(filters: OpportunityFilters): Promise<OpportunityRecord[]>;
  getPublicOpportunity(id: number): Promise<OpportunityRecord | undefined>;
  getCandidateApplicationProfile(userId: string): Promise<ProfessionalProfileWithOwner | undefined>;
  getCandidateApplications(userId: string): Promise<ApplicationRecord[]>;
  getCandidateApplication(userId: string, id: number): Promise<ApplicationRecord | undefined>;
  createApplication(input: {
    jobId: number;
    candidateUserId: string;
    sharedSections: SharedSection[];
    sharedProfile: Record<string, unknown>;
    consentVersion: string;
  }): Promise<ApplicationRecord | undefined>;
  withdrawApplication(userId: string, id: number): Promise<ApplicationRecord | undefined>;
  getEmployerApplications(userId: string, jobId: number): Promise<ApplicationRecord[] | undefined>;
  getEmployerApplication(
    userId: string,
    id: number,
    permission?: OrganizationPermission,
  ): Promise<ApplicationRecord | undefined>;
  updateEmployerApplication(
    userId: string,
    id: number,
    input: { status: ApplicationStatus; candidateMessage?: string | null },
  ): Promise<ApplicationRecord | undefined>;
  addEmployerApplicationNote(userId: string, id: number, body: string): Promise<boolean>;
}

const idSchema = z.string().trim().min(1).max(128);
const positiveInt = z.coerce.number().int().min(1).max(2147483647);
const filterText = z.string().trim().max(100).refine((value) => !value.includes("\0"));
const discoveryQuerySchema = z.object({
  q: filterText.optional(),
  skill: filterText.optional(),
  specialization: filterText.optional(),
  level: z.enum(["entry", "early-career", "mid", "senior", "lead", "other"]).optional(),
  type: z.enum(["full-time", "part-time", "contract", "internship"]).optional(),
  workType: z.enum(["remote", "hybrid", "onsite"]).optional(),
  location: filterText.optional(),
  organization: filterText.optional(),
  sort: z.enum(["newest", "deadline", "title"]).default("newest"),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();
const createOpportunityBodySchema = opportunityInputSchema;
const candidateSectionSchema = z.array(z.enum([
  "identity",
  "headline",
  "bio",
  "location",
  "specialization",
  "experienceLevel",
  "skills",
  "experience",
  "education",
  "certifications",
  "projects",
  "contactEmail",
])).min(1).max(12).refine((items) => new Set(items).size === items.length, "Profile sections must be unique");
const applicationBodySchema = applicationSubmissionSchema.extend({
  sharedSections: candidateSectionSchema,
});

const allowedOpportunityTransitions: Record<OpportunityStatus, OpportunityStatus[]> = {
  draft: ["published", "archived"],
  published: ["paused", "closed", "archived"],
  paused: ["published", "closed", "archived"],
  closed: ["archived"],
  archived: [],
};
const allowedApplicationTransitions: Record<ApplicationStatus, ApplicationStatus[]> = {
  submitted: ["under_review", "rejected", "withdrawn"],
  under_review: ["shortlisted", "rejected", "withdrawn"],
  shortlisted: ["interview", "selected", "rejected", "withdrawn"],
  interview: ["selected", "rejected", "withdrawn"],
  selected: [],
  rejected: [],
  withdrawn: [],
};

export function isOpportunityTransitionAllowed(from: OpportunityStatus, to: OpportunityStatus): boolean {
  return allowedOpportunityTransitions[from].includes(to);
}

export function isApplicationTransitionAllowed(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return allowedApplicationTransitions[from].includes(to);
}

function profileSnapshot(
  profile: ProfessionalProfileWithOwner,
  selectedSections: SharedSection[],
): Record<string, unknown> {
  const selected = new Set(selectedSections);
  const snapshot: Record<string, unknown> = {};
  if (selected.has("identity")) {
    snapshot.identity = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "CyberConnect member";
  }
  for (const key of ["headline", "bio", "location", "specialization", "experienceLevel"] as const) {
    if (selected.has(key) && profile[key] !== null) snapshot[key] = profile[key];
  }
  if (selected.has("skills")) {
    snapshot.skills = profile.skills.map(({ name, category, description }) => ({
      name,
      category,
      description,
      claimStatus: "Self-reported",
    }));
  }
  if (selected.has("experience")) {
    snapshot.experience = profile.experience.map(({
      title, organization, employmentType, location, startDate, endDate, isCurrent, description, evidenceUrl,
    }) => ({
      title, organization, employmentType, location, startDate, endDate, isCurrent, description,
      claimStatus: evidenceUrl ? "Evidence submitted · not reviewed" : "Self-reported",
    }));
  }
  if (selected.has("education")) {
    snapshot.education = profile.education.map(({
      institution, qualification, fieldOfStudy, startDate, endDate, evidenceUrl,
    }) => ({
      institution, qualification, fieldOfStudy, startDate, endDate,
      claimStatus: evidenceUrl ? "Evidence submitted · not reviewed" : "Self-reported",
    }));
  }
  if (selected.has("certifications")) {
    snapshot.certifications = profile.certifications.map(({
      name, issuer, issueDate, expiryDate, evidenceUrl,
    }) => ({
      name, issuer, issueDate, expiryDate,
      claimStatus: evidenceUrl ? "Evidence submitted · not reviewed" : "Self-reported",
    }));
  }
  if (selected.has("projects")) {
    snapshot.projects = profile.projects.map(({
      name, description, role, technologies, projectUrl, evidenceUrl,
    }) => ({
      name, description, role, technologies, projectUrl,
      claimStatus: evidenceUrl ? "Evidence submitted · not reviewed" : "Self-reported",
    }));
  }
  if (selected.has("contactEmail")) {
    if (!profile.contactEmail || !profile.showContactInfo) {
      throw new Error("Contact email sharing is not enabled on this professional profile");
    }
    snapshot.contactEmail = profile.contactEmail;
  }
  return snapshot;
}

export function publicOpportunity(record: OpportunityRecord) {
  return {
    id: record.id,
    title: record.title,
    organization: record.company,
    description: record.description,
    responsibilities: record.responsibilities,
    requirements: record.requirements,
    requiredSkills: record.requiredSkills,
    preferredSkills: record.preferredSkills,
    experienceRequirements: record.experienceRequirements,
    employmentType: record.type,
    workplaceArrangement: record.workType,
    experienceLevel: record.level,
    location: record.location,
    compensation: record.salary,
    specialization: record.specialization,
    applicationDeadline: record.applicationDeadline,
    applicationInstructions: record.applicationInstructions,
    publishedAt: record.publishedAt,
    organizationEvidence: record.organizationEvidenceStatus,
  };
}

function candidateApplication(record: ApplicationRecord) {
  return {
    id: record.id,
    opportunityId: record.jobId,
    opportunityTitle: record.opportunityTitle,
    organizationName: record.recipientOrganizationName,
    sharedSections: record.sharedSections,
    sharedProfile: record.sharedProfile,
    status: record.status,
    candidateMessage: record.candidateMessage,
    submittedAt: record.submittedAt,
    statusUpdatedAt: record.statusUpdatedAt,
    consentAt: record.consentAt,
    consentVersion: record.consentVersion,
    retentionExpiresAt: record.retentionExpiresAt,
    withdrawnAt: record.withdrawnAt,
  };
}

function employerApplication(record: ApplicationRecord) {
  return {
    ...candidateApplication(record),
    internalNotes: record.notes ?? [],
  };
}

function numericId(value: string): number | undefined {
  const parsed = positiveInt.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function createOpportunityRouter(
  storage: OpportunityStorage,
  authenticate: RequestHandler = requireAuth(),
  applicationRateLimit: (userId: string, ip: string) => Promise<boolean> =
    (userId, ip) => checkAuthRateLimits("application", userId, ip),
  discoveryRateLimit: (ip: string) => Promise<boolean> =
    (ip) => checkAuthRateLimits("discovery", ip, ip),
) {
  const router = Router();
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  const requireUser: RequestHandler = (req, res, next) => {
    if (!req.authUser?.id) return res.status(401).json({ message: "Unauthorized" });
    next();
  };

  router.get("/opportunities", async (req, res) => {
    const parsed = discoveryQuerySchema.safeParse(req.query);
    if (!parsed.success) return res.status(400).json({ message: "Invalid opportunity search filters" });
    try {
      let rateAllowed: boolean;
      try {
        rateAllowed = await discoveryRateLimit(req.ip || "unknown");
      } catch (error) {
        console.error("Opportunity discovery rate limit check failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
        return res.status(503).json({ message: "Opportunity discovery is temporarily unavailable" });
      }
      if (!rateAllowed) return res.status(429).json({ message: "Too many opportunity searches. Please try again later." });
      const { page, limit, ...filters } = parsed.data;
      const records = await storage.searchPublicOpportunities({
        ...filters,
        offset: (page - 1) * limit,
        limit,
      });
      return res.json({ opportunities: records.map(publicOpportunity), page, limit });
    } catch (error) {
      console.error("Public opportunity search failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to search opportunities" });
    }
  });

  router.get("/opportunities/:id", async (req, res) => {
    const id = numericId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid opportunity ID" });
    try {
      let rateAllowed: boolean;
      try {
        rateAllowed = await discoveryRateLimit(req.ip || "unknown");
      } catch (error) {
        console.error("Opportunity detail rate limit check failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
        return res.status(503).json({ message: "Opportunity details are temporarily unavailable" });
      }
      if (!rateAllowed) return res.status(429).json({ message: "Too many opportunity requests. Please try again later." });
      const record = await storage.getPublicOpportunity(id);
      if (!record) return res.status(404).json({ message: "Opportunity not found" });
      return res.json({ opportunity: publicOpportunity(record) });
    } catch (error) {
      console.error("Public opportunity read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load opportunity" });
    }
  });

  router.post("/employer/organizations", authenticate, requireUser, async (req, res) => {
    const parsed = createOrganizationSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid organization details" });
    try {
      const organization = await storage.createOrganization(req.authUser!.id, parsed.data);
      return res.status(201).json({ organization });
    } catch (error) {
      console.error("Organization creation failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to create organization" });
    }
  });

  router.get("/employer/organizations", authenticate, requireUser, async (req, res) => {
    try {
      return res.json({ organizations: await storage.listEmployerOrganizations(req.authUser!.id) });
    } catch (error) {
      console.error("Employer organizations read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load employer organizations" });
    }
  });

  router.get("/employer/opportunities", authenticate, requireUser, async (req, res) => {
    const organizationId = req.query.organizationId === undefined
      ? undefined
      : idSchema.safeParse(req.query.organizationId);
    if (organizationId && (!organizationId.success)) return res.status(400).json({ message: "Invalid organization ID" });
    try {
      const opportunities = await storage.listEmployerOpportunities(
        req.authUser!.id,
        organizationId?.success ? organizationId.data : undefined,
      );
      return res.json({ opportunities });
    } catch (error) {
      console.error("Employer opportunities read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load employer opportunities" });
    }
  });

  router.post("/employer/organizations/:organizationId/opportunities", authenticate, requireUser, async (req, res) => {
    const organizationId = idSchema.safeParse(req.params.organizationId);
    const parsed = createOpportunityBodySchema.safeParse(req.body);
    if (!organizationId.success || !parsed.success) return res.status(400).json({ message: "Invalid opportunity details" });
    try {
      const record = await storage.createOpportunity(req.authUser!.id, organizationId.data, parsed.data);
      if (!record) return res.status(404).json({ message: "Organization not found" });
      return res.status(201).json({ opportunity: record });
    } catch (error) {
      console.error("Opportunity creation failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to create opportunity" });
    }
  });

  router.patch("/employer/opportunities/:id", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    const parsed = opportunityUpdateSchema.safeParse(req.body);
    if (!id || !parsed.success) return res.status(400).json({ message: "Invalid opportunity update" });
    try {
      const record = await storage.updateOpportunity(req.authUser!.id, id, parsed.data);
      if (!record) return res.status(404).json({ message: "Opportunity not found" });
      return res.json({ opportunity: record });
    } catch (error) {
      console.error("Opportunity update failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to update opportunity" });
    }
  });

  router.post("/employer/opportunities/:id/transition", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    const parsed = opportunityTransitionSchema.safeParse(req.body);
    if (!id || !parsed.success) return res.status(400).json({ message: "Invalid opportunity status" });
    try {
      const record = await storage.transitionOpportunity(req.authUser!.id, id, parsed.data.status);
      if (!record) return res.status(404).json({ message: "Opportunity not found or transition not permitted" });
      return res.json({ opportunity: record });
    } catch (error) {
      console.error("Opportunity lifecycle transition failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to change opportunity status" });
    }
  });

  router.post("/opportunities/:id/applications", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    const parsed = applicationBodySchema.safeParse(req.body);
    if (!id || !parsed.success) return res.status(400).json({ message: "Invalid application or consent" });
    try {
      let rateAllowed: boolean;
      try {
        rateAllowed = await applicationRateLimit(req.authUser!.id, req.ip || "unknown");
      } catch (error) {
        console.error("Application rate limit check failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
        return res.status(503).json({ message: "Application submission is temporarily unavailable" });
      }
      if (!rateAllowed) return res.status(429).json({ message: "Too many application submissions. Please try again later." });
      const profile = await storage.getCandidateApplicationProfile(req.authUser!.id);
      if (!profile) return res.status(400).json({ message: "Complete your professional profile before applying" });
      const snapshot = profileSnapshot(profile, parsed.data.sharedSections);
      const application = await storage.createApplication({
        jobId: id,
        candidateUserId: req.authUser!.id,
        sharedSections: parsed.data.sharedSections,
        sharedProfile: snapshot,
        consentVersion: parsed.data.consentVersion,
      });
      if (!application) return res.status(409).json({ message: "This opportunity is closed or unavailable for applications" });
      return res.status(201).json({ application: candidateApplication(application) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes("Contact email sharing is not enabled")) {
        return res.status(400).json({ message: "Enable professional contact sharing before selecting contact email" });
      }
      if ((error as { code?: string })?.code === "23505") {
        return res.status(409).json({ message: "You already have an active application for this opportunity" });
      }
      console.error("Opportunity application submission failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to submit application" });
    }
  });

  router.get("/applications/me", authenticate, requireUser, async (req, res) => {
    try {
      const applications = await storage.getCandidateApplications(req.authUser!.id);
      return res.json({ applications: applications.map(candidateApplication) });
    } catch (error) {
      console.error("Candidate application list failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load applications" });
    }
  });

  router.get("/applications/:id", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid application ID" });
    try {
      const application = await storage.getCandidateApplication(req.authUser!.id, id);
      if (!application) return res.status(404).json({ message: "Application not found" });
      return res.json({ application: candidateApplication(application) });
    } catch (error) {
      console.error("Candidate application read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load application" });
    }
  });

  router.post("/applications/:id/withdraw", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid application ID" });
    try {
      const application = await storage.withdrawApplication(req.authUser!.id, id);
      if (!application) return res.status(409).json({ message: "This application cannot be withdrawn" });
      return res.json({ application: candidateApplication(application) });
    } catch (error) {
      console.error("Application withdrawal failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to withdraw application" });
    }
  });

  router.get("/employer/opportunities/:jobId/applications", authenticate, requireUser, async (req, res) => {
    const jobId = numericId(req.params.jobId);
    if (!jobId) return res.status(400).json({ message: "Invalid opportunity ID" });
    try {
      const applications = await storage.getEmployerApplications(req.authUser!.id, jobId);
      if (!applications) return res.status(404).json({ message: "Opportunity not found" });
      return res.json({ applications: applications.map(employerApplication) });
    } catch (error) {
      console.error("Employer application list failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load opportunity applications" });
    }
  });

  router.get("/employer/applications/:id", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    if (!id) return res.status(400).json({ message: "Invalid application ID" });
    try {
      const application = await storage.getEmployerApplication(req.authUser!.id, id);
      if (!application) return res.status(404).json({ message: "Application not found" });
      return res.json({ application: employerApplication(application) });
    } catch (error) {
      console.error("Employer application read failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to load application review" });
    }
  });

  router.patch("/employer/applications/:id/status", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    const parsed = applicationStatusUpdateSchema.safeParse(req.body);
    if (!id || !parsed.success) return res.status(400).json({ message: "Invalid application status update" });
    try {
      const existing = await storage.getEmployerApplication(
        req.authUser!.id,
        id,
        "organization.applications.manage",
      );
      if (!existing) return res.status(404).json({ message: "Application not found" });
      if (!isApplicationTransitionAllowed(existing.status as ApplicationStatus, parsed.data.status)) {
        return res.status(409).json({ message: "Application status transition is not permitted" });
      }
      const application = await storage.updateEmployerApplication(req.authUser!.id, id, parsed.data);
      if (!application) return res.status(409).json({ message: "Application status transition is not permitted" });
      return res.json({ application: employerApplication(application) });
    } catch (error) {
      console.error("Employer application status update failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to update application status" });
    }
  });

  router.post("/employer/applications/:id/notes", authenticate, requireUser, async (req, res) => {
    const id = numericId(req.params.id);
    const parsed = applicationNoteSchema.safeParse(req.body);
    if (!id || !parsed.success) return res.status(400).json({ message: "Invalid internal note" });
    try {
      const added = await storage.addEmployerApplicationNote(req.authUser!.id, id, parsed.data.body);
      if (!added) return res.status(404).json({ message: "Application not found" });
      return res.status(201).json({ success: true });
    } catch (error) {
      console.error("Internal recruitment note write failed", { errorName: error instanceof Error ? error.name : "UnknownError" });
      return res.status(500).json({ message: "Unable to save internal note" });
    }
  });

  return router;
}

export { profileSnapshot };
