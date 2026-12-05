import {
  content,
  events,
  jobs,
  organizations,
  organizationMemberships,
  opportunityApplications,
  opportunityApplicationNotes,
  opportunityAuditEvents,
  organizationEvidenceSubmissions,
  organizationEvidenceStatuses,
  professionalProfiles,
  users,
  organizationProfileUpdateSchema,
  type OrganizationContentCreate,
  type OrganizationContentUpdate,
  type OrganizationEventCreate,
  type OrganizationEventUpdate,
  type OpportunityApplication,
  type OpportunityInput,
  type Content,
  type Event,
  type OrganizationEvidenceReviewInput,
  type OrganizationEvidenceSubmissionInput,
} from "@shared/schema";
import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "./db";
import {
  hasOrganizationPermission,
  ORGANIZATION_ROLES,
  resolveOrganizationPermission,
  rolesWithOrganizationPermission,
  type OrganizationPermission,
} from "./organization-permissions";
import type {
  OrganizationProfileRecord,
  OrganizationProfileStorage,
} from "./organization-profile-routes";
import type {
  OrganizationDirectoryFilters,
  OrganizationPublicStorage,
} from "./organization-public-routes";
import type { OrganizationEvidenceStorage } from "./organization-evidence-routes";
import type { OrganizationIntegrationStorage } from "./organization-integration-routes";
import type {
  ApplicationRecord,
  OpportunityFilters,
  OpportunityRecord,
  OpportunityStorage,
} from "./opportunity-routes";
import { isApplicationTransitionAllowed, isOpportunityTransitionAllowed } from "./opportunity-routes";

type Lifecycle = "draft" | "published" | "paused" | "closed" | "archived";
type CandidateStatus = "submitted" | "under_review" | "shortlisted" | "interview" | "selected" | "rejected" | "withdrawn";
const APPLICATION_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;
const WITHDRAWN_APPLICATION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

function requireDatabase() {
  if (!db) throw new Error("Database not initialized. Check DATABASE_URL environment variable.");
  return db;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

const publicOrganizationEvidenceStatus = sql<typeof organizationEvidenceStatuses[number]>`
  CASE
    WHEN ${organizations.evidenceStatus} = 'verified'
      AND ${organizations.evidenceExpiresAt} IS NOT NULL
      AND ${organizations.evidenceExpiresAt} <= now()
    THEN 'expired'
    ELSE ${organizations.evidenceStatus}
  END
`;

function toOpportunityRecord(row: {
  job: typeof jobs.$inferSelect;
  organizationName: string;
  evidenceStatus: string;
  evidenceExpiresAt?: Date | null;
}): OpportunityRecord {
  const evidenceStatus = row.evidenceStatus === "verified" &&
    row.evidenceExpiresAt &&
    row.evidenceExpiresAt.getTime() <= Date.now()
    ? "expired"
    : organizationEvidenceStatuses.find((status) => status === row.evidenceStatus) ?? "unverified";
  return {
    id: row.job.id,
    organizationId: row.job.organizationId!,
    title: row.job.title,
    company: row.organizationName,
    description: row.job.description,
    responsibilities: row.job.responsibilities,
    requirements: row.job.requirements,
    requiredSkills: row.job.requiredSkills,
    preferredSkills: row.job.preferredSkills,
    experienceRequirements: row.job.experienceRequirements,
    type: row.job.type,
    workType: row.job.workType,
    level: row.job.level,
    location: row.job.location,
    salary: row.job.salary,
    specialization: row.job.specialization,
    applicationDeadline: row.job.applicationDeadline,
    applicationInstructions: row.job.applicationInstructions,
    publicationStatus: row.job.publicationStatus as Lifecycle,
    moderationStatus: row.job.status,
    isActive: row.job.isActive === true,
    publishedAt: row.job.publishedAt,
    organizationEvidenceStatus: evidenceStatus,
  };
}

async function writeAudit(
  executor: any,
  input: {
    actorUserId: string;
    organizationId?: string | null;
    jobId?: number | null;
    applicationId?: number | null;
    action: string;
    details?: Record<string, unknown>;
  },
) {
  await executor.insert(opportunityAuditEvents).values({
    actorUserId: input.actorUserId,
    organizationId: input.organizationId ?? null,
    jobId: input.jobId ?? null,
    applicationId: input.applicationId ?? null,
    action: input.action,
    details: input.details ?? {},
  });
}

async function requireOrganizationPermission(
  executor: any,
  userId: string,
  organizationId: string,
  permission: OrganizationPermission,
) {
  const access = await resolveOrganizationPermission(executor, userId, organizationId, permission);
  if (!access.allowed && access.organizationExists) {
    await writeAudit(executor, {
      actorUserId: userId,
      organizationId,
      action: "organization_access_denied",
      details: { permission },
    });
  }
  return access.allowed;
}

async function getEmployerJob(
  executor: any,
  userId: string,
  jobId: number,
  permission: OrganizationPermission,
) {
  const [row] = await executor
    .select({
      job: jobs,
      organizationName: organizations.name,
      evidenceStatus: publicOrganizationEvidenceStatus,
      membershipRole: organizationMemberships.role,
      membershipStatus: organizationMemberships.status,
    })
    .from(jobs)
    .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
    .leftJoin(organizationMemberships, and(
      eq(organizationMemberships.organizationId, organizations.id),
      eq(organizationMemberships.userId, userId),
    ))
    .where(eq(jobs.id, jobId))
    .limit(1);
  if (!row || !row.job.organizationId) return undefined;
  if (!hasOrganizationPermission({
    role: row.membershipRole,
    status: row.membershipStatus,
  }, permission)) {
    await writeAudit(executor, {
      actorUserId: userId,
      organizationId: row.job.organizationId,
      jobId,
      action: "organization_access_denied",
      details: { permission },
    });
    return undefined;
  }
  return toOpportunityRecord(row);
}

function publicOpportunityConditions() {
  return and(
    isNotNull(jobs.organizationId),
    eq(jobs.publicationStatus, "published"),
    eq(jobs.status, "approved"),
    eq(jobs.isActive, true),
    or(isNull(jobs.applicationDeadline), gt(jobs.applicationDeadline, new Date())),
  );
}

function toApplicationRecord(application: OpportunityApplication): ApplicationRecord {
  return { ...application };
}

async function withApplicationNotes(executor: any, application: OpportunityApplication): Promise<ApplicationRecord> {
  const notes = await executor
    .select({
      id: opportunityApplicationNotes.id,
      body: opportunityApplicationNotes.body,
      createdAt: opportunityApplicationNotes.createdAt,
      authorUserId: opportunityApplicationNotes.authorUserId,
    })
    .from(opportunityApplicationNotes)
    .where(eq(opportunityApplicationNotes.applicationId, application.id))
    .orderBy(asc(opportunityApplicationNotes.createdAt));
  return { ...application, notes };
}

async function employerApplication(
  executor: any,
  userId: string,
  applicationId: number,
  permission: OrganizationPermission,
) {
  const [row] = await executor
    .select({
      application: opportunityApplications,
      membershipRole: organizationMemberships.role,
      membershipStatus: organizationMemberships.status,
    })
    .from(opportunityApplications)
    .innerJoin(
      organizationMemberships,
      and(
        eq(organizationMemberships.organizationId, opportunityApplications.organizationId),
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.status, "active"),
        inArray(
          organizationMemberships.role,
          rolesWithOrganizationPermission(permission),
        ),
      ),
    )
    .where(eq(opportunityApplications.id, applicationId))
    .limit(1);
  if (row && hasOrganizationPermission({
    role: row.membershipRole,
    status: row.membershipStatus,
  }, permission)) {
    return row.application as OpportunityApplication;
  }

  const [scope] = await executor
    .select({
      organizationId: opportunityApplications.organizationId,
    })
    .from(opportunityApplications)
    .where(eq(opportunityApplications.id, applicationId))
    .limit(1);
  if (scope) {
    await writeAudit(executor, {
      actorUserId: userId,
      organizationId: scope.organizationId,
      applicationId,
      action: "organization_access_denied",
      details: { permission },
    });
  }
  return undefined;
}

export const opportunityStorage: OpportunityStorage &
  OrganizationProfileStorage &
  OrganizationPublicStorage &
  OrganizationEvidenceStorage &
  OrganizationIntegrationStorage = {
  async createOrganization(userId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.insert(organizations).values({
        name: input.name,
        website: input.website ?? null,
        evidenceStatus: "unverified",
        createdBy: userId,
      }).returning();
      await tx.insert(organizationMemberships).values({
        organizationId: organization.id,
        userId,
        role: "owner",
        status: "active",
      });
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: organization.id,
        action: "organization_created",
        details: { evidenceStatus: "unverified" },
      });
      return organization;
    });
  },

  async listEmployerOrganizations(userId) {
    const database = requireDatabase();
    const organizationsWithMemberships = await database
      .select({
        id: organizations.id,
        name: organizations.name,
        website: organizations.website,
        evidenceStatus: publicOrganizationEvidenceStatus,
        role: organizationMemberships.role,
      })
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.status, "active"),
        inArray(organizationMemberships.role, ORGANIZATION_ROLES),
      ))
      .orderBy(asc(organizations.name));
    return organizationsWithMemberships.map((organization: {
      id: string;
      name: string;
      website: string | null;
      evidenceStatus: typeof organizationEvidenceStatuses[number];
      role: string;
    }) => ({
      ...organization,
      permissions: {
        canManageProfile: hasOrganizationPermission(
          { role: organization.role, status: "active" },
          "organization.profile.manage",
        ),
        canManageMembers: hasOrganizationPermission(
          { role: organization.role, status: "active" },
          "organization.members.manage",
        ),
        canManageOpportunities: hasOrganizationPermission(
          { role: organization.role, status: "active" },
          "organization.opportunities.manage",
        ),
      },
    }));
  },

  async getOrganizationProfile(userId, organizationId) {
    const database = requireDatabase();
    const [access] = await database
      .select({
        organization: {
          id: organizations.id,
          name: organizations.name,
          website: organizations.website,
          description: organizations.description,
          industry: organizations.industry,
          organizationType: organizations.organizationType,
          headquartersCountry: organizations.headquartersCountry,
          headquartersCity: organizations.headquartersCity,
          logoUrl: organizations.logoUrl,
          publicProfileEnabled: organizations.publicProfileEnabled,
          evidenceStatus: publicOrganizationEvidenceStatus,
          createdAt: organizations.createdAt,
          updatedAt: organizations.updatedAt,
        },
        role: organizationMemberships.role,
        status: organizationMemberships.status,
      })
      .from(organizations)
      .innerJoin(
        organizationMemberships,
        and(
          eq(organizationMemberships.organizationId, organizations.id),
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.status, "active"),
          inArray(organizationMemberships.role, ORGANIZATION_ROLES),
        ),
      )
      .where(eq(organizations.id, organizationId))
      .limit(1);
    if (!access) return undefined;
    return {
      ...access,
      organization: access.organization as OrganizationProfileRecord,
    };
  },

  async getPublicOrganizationProfile(organizationId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx
        .select({
          id: organizations.id,
          name: organizations.name,
          website: organizations.website,
          description: organizations.description,
          industry: organizations.industry,
          organizationType: organizations.organizationType,
          headquartersCountry: organizations.headquartersCountry,
          headquartersCity: organizations.headquartersCity,
          evidenceStatus: publicOrganizationEvidenceStatus,
        })
        .from(organizations)
        .where(and(
          eq(organizations.id, organizationId),
          eq(organizations.publicProfileEnabled, true),
        ))
        .limit(1);
      if (!organization) return undefined;

      const opportunityRows = await tx
        .select({
          job: jobs,
          organizationName: organizations.name,
          evidenceStatus: publicOrganizationEvidenceStatus,
        })
        .from(jobs)
        .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
        .where(and(
          eq(organizations.id, organizationId),
          eq(organizations.publicProfileEnabled, true),
          publicOpportunityConditions(),
        ))
        .orderBy(desc(jobs.publishedAt), desc(jobs.id))
        .limit(20);

      return {
        organization,
        opportunities: opportunityRows.map(toOpportunityRecord),
      };
    }, { isolationLevel: "repeatable read" });
  },

  async searchPublicOrganizations(filters: OrganizationDirectoryFilters) {
    const database = requireDatabase();
    const conditions = [eq(organizations.publicProfileEnabled, true)];
    if (filters.q) {
      conditions.push(ilike(organizations.name, `%${escapeLikePattern(filters.q)}%`));
    }
    if (filters.industry) conditions.push(eq(organizations.industry, filters.industry));
    if (filters.organizationType) {
      conditions.push(eq(organizations.organizationType, filters.organizationType));
    }
    if (filters.country) {
      conditions.push(ilike(organizations.headquartersCountry, `%${escapeLikePattern(filters.country)}%`));
    }
    if (filters.city) {
      conditions.push(ilike(organizations.headquartersCity, `%${escapeLikePattern(filters.city)}%`));
    }

    const rows = await database
      .select({
        id: organizations.id,
        name: organizations.name,
        website: organizations.website,
        description: organizations.description,
        industry: organizations.industry,
        organizationType: organizations.organizationType,
        headquartersCountry: organizations.headquartersCountry,
        headquartersCity: organizations.headquartersCity,
        evidenceStatus: publicOrganizationEvidenceStatus,
      })
      .from(organizations)
      .where(and(...conditions))
      .orderBy(asc(organizations.name), asc(organizations.id))
      .limit(filters.limit + 1)
      .offset(filters.offset);

    return {
      organizations: rows.slice(0, filters.limit),
      hasMore: rows.length > filters.limit,
    };
  },

  async setPublicOrganizationProfile(userId, organizationId, enabled) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [current] = await tx
        .select({
          id: organizations.id,
          publicProfileEnabled: organizations.publicProfileEnabled,
        })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!current) return undefined;
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.settings.manage",
      )) return undefined;

      if (current.publicProfileEnabled !== enabled) {
        const [updated] = await tx.update(organizations).set({
          publicProfileEnabled: enabled,
          updatedAt: new Date(),
        }).where(eq(organizations.id, organizationId))
          .returning({ publicProfileEnabled: organizations.publicProfileEnabled });
        if (!updated) return undefined;
        await writeAudit(tx, {
          actorUserId: userId,
          organizationId,
          action: "organization_public_profile_visibility_changed",
          details: { enabled },
        });
        return updated.publicProfileEnabled;
      }
      return current.publicProfileEnabled;
    });
  },

  async updateOrganizationProfile(userId, organizationId, input) {
    const database = requireDatabase();
    const parsed = organizationProfileUpdateSchema.safeParse(input);
    if (!parsed.success) return undefined;

    return database.transaction(async (tx: any) => {
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.profile.manage",
      )) return undefined;
      const [organization] = await tx.update(organizations).set({
        ...parsed.data,
        updatedAt: new Date(),
      }).where(eq(organizations.id, organizationId)).returning({
        id: organizations.id,
        name: organizations.name,
        website: organizations.website,
        description: organizations.description,
        industry: organizations.industry,
        organizationType: organizations.organizationType,
        headquartersCountry: organizations.headquartersCountry,
        headquartersCity: organizations.headquartersCity,
        logoUrl: organizations.logoUrl,
        publicProfileEnabled: organizations.publicProfileEnabled,
        evidenceStatus: publicOrganizationEvidenceStatus,
        createdAt: organizations.createdAt,
        updatedAt: organizations.updatedAt,
      });
      if (!organization) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_profile_updated",
        details: { fields: Object.keys(parsed.data).sort() },
      });
      return organization as OrganizationProfileRecord;
    });
  },

  async createOpportunity(userId, organizationId, input: OpportunityInput) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.opportunities.manage",
      )) return undefined;
      const [organization] = await tx.select().from(organizations)
        .where(eq(organizations.id, organizationId)).limit(1);
      if (!organization) return undefined;
      const [job] = await tx.insert(jobs).values({
        title: input.title,
        company: organization.name,
        location: input.location,
        salary: input.salary,
        type: input.type,
        workType: input.workType,
        level: input.level,
        description: input.description,
        responsibilities: input.responsibilities,
        requirements: input.requiredSkills.join(", "),
        requiredSkills: input.requiredSkills,
        preferredSkills: input.preferredSkills,
        experienceRequirements: input.experienceRequirements,
        specialization: input.specialization,
        applicationDeadline: input.applicationDeadline ? new Date(`${input.applicationDeadline}T23:59:59.999Z`) : null,
        applicationInstructions: input.applicationInstructions,
        organizationId,
        posterId: userId,
        status: "pending",
        isActive: false,
        publicationStatus: "draft",
      }).returning();
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        jobId: job.id,
        action: "opportunity_created",
        details: { publicationStatus: "draft" },
      });
      return toOpportunityRecord({
        job,
        organizationName: organization.name,
        evidenceStatus: organization.evidenceStatus,
        evidenceExpiresAt: organization.evidenceExpiresAt,
      });
    });
  },

  async updateOpportunity(userId, id, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const existing = await getEmployerJob(
        tx,
        userId,
        id,
        "organization.opportunities.manage",
      );
      if (!existing || ["closed", "archived"].includes(existing.publicationStatus)) return undefined;
      const [job] = await tx.update(jobs).set({
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.salary !== undefined ? { salary: input.salary } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.workType !== undefined ? { workType: input.workType } : {}),
        ...(input.level !== undefined ? { level: input.level } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.responsibilities !== undefined ? { responsibilities: input.responsibilities } : {}),
        ...(input.requiredSkills !== undefined ? {
          requiredSkills: input.requiredSkills,
          requirements: input.requiredSkills.join(", "),
        } : {}),
        ...(input.preferredSkills !== undefined ? { preferredSkills: input.preferredSkills } : {}),
        ...(input.experienceRequirements !== undefined ? { experienceRequirements: input.experienceRequirements } : {}),
        ...(input.specialization !== undefined ? { specialization: input.specialization } : {}),
        ...(input.applicationDeadline !== undefined ? {
          applicationDeadline: input.applicationDeadline ? new Date(`${input.applicationDeadline}T23:59:59.999Z`) : null,
        } : {}),
        ...(input.applicationInstructions !== undefined ? { applicationInstructions: input.applicationInstructions } : {}),
        status: "pending",
        moderatedBy: null,
        moderatedAt: null,
        rejectionReason: null,
        updatedAt: new Date(),
      }).where(and(
        eq(jobs.id, id),
        eq(jobs.organizationId, existing.organizationId),
        eq(jobs.publicationStatus, existing.publicationStatus),
      )).returning();
      if (!job) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: existing.organizationId,
        jobId: id,
        action: "opportunity_updated",
        details: { moderationReset: true },
      });
      const [org] = await tx.select().from(organizations)
        .where(eq(organizations.id, existing.organizationId)).limit(1);
      return toOpportunityRecord({
        job,
        organizationName: org.name,
        evidenceStatus: org.evidenceStatus,
        evidenceExpiresAt: org.evidenceExpiresAt,
      });
    });
  },

  async transitionOpportunity(userId, id, nextStatus) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const existing = await getEmployerJob(
        tx,
        userId,
        id,
        "organization.opportunities.manage",
      );
      if (!existing || !isOpportunityTransitionAllowed(existing.publicationStatus, nextStatus)) return undefined;
      const [job] = await tx.update(jobs).set({
        publicationStatus: nextStatus,
        isActive: nextStatus === "published",
        ...(nextStatus === "published" ? { publishedAt: new Date() } : {}),
        updatedAt: new Date(),
      }).where(and(
        eq(jobs.id, id),
        eq(jobs.organizationId, existing.organizationId),
        eq(jobs.publicationStatus, existing.publicationStatus),
      )).returning();
      if (!job) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: existing.organizationId,
        jobId: id,
        action: "opportunity_lifecycle_changed",
        details: { from: existing.publicationStatus, to: nextStatus },
      });
      const [org] = await tx.select().from(organizations)
        .where(eq(organizations.id, existing.organizationId)).limit(1);
      return toOpportunityRecord({
        job,
        organizationName: org.name,
        evidenceStatus: org.evidenceStatus,
        evidenceExpiresAt: org.evidenceExpiresAt,
      });
    });
  },

  async listEmployerOpportunities(userId, organizationId) {
    const database = requireDatabase();
    if (organizationId && !await requireOrganizationPermission(
      database,
      userId,
      organizationId,
      "organization.opportunities.manage",
    )) return [];
    const conditions = [
      eq(organizationMemberships.userId, userId),
      eq(organizationMemberships.status, "active"),
      inArray(
        organizationMemberships.role,
        rolesWithOrganizationPermission("organization.opportunities.manage"),
      ),
    ];
    if (organizationId) conditions.push(eq(organizations.id, organizationId));
    const rows = await database
      .select({
        job: jobs,
        organizationName: organizations.name,
        evidenceStatus: publicOrganizationEvidenceStatus,
      })
      .from(jobs)
      .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
      .innerJoin(organizationMemberships, eq(organizationMemberships.organizationId, organizations.id))
      .where(and(...conditions))
      .orderBy(desc(jobs.createdAt));
    return rows.map(toOpportunityRecord);
  },

  async searchPublicOpportunities(filters: OpportunityFilters) {
    const database = requireDatabase();
    const conditions = [publicOpportunityConditions()];
    if (filters.q) {
      const term = `%${filters.q.replace(/[\\%_]/g, "\\$&")}%`;
      conditions.push(or(
        ilike(jobs.title, term),
        ilike(organizations.name, term),
        ilike(jobs.description, term),
        ilike(jobs.location, term),
      )!);
    }
    if (filters.skill) {
      conditions.push(sql`EXISTS (
        SELECT 1 FROM jsonb_array_elements_text(${jobs.requiredSkills} || ${jobs.preferredSkills}) AS skill(value)
        WHERE lower(skill.value) = lower(${filters.skill})
      )`);
    }
    if (filters.specialization) conditions.push(ilike(jobs.specialization, `%${filters.specialization}%`));
    if (filters.level) conditions.push(eq(jobs.level, filters.level));
    if (filters.type) conditions.push(eq(jobs.type, filters.type));
    if (filters.workType) conditions.push(eq(jobs.workType, filters.workType));
    if (filters.location) conditions.push(ilike(jobs.location, `%${filters.location.replace(/[\\%_]/g, "\\$&")}%`));
    if (filters.organization) conditions.push(ilike(organizations.name, `%${filters.organization.replace(/[\\%_]/g, "\\$&")}%`));

    const orderBy = filters.sort === "title"
      ? asc(jobs.title)
      : filters.sort === "deadline"
        ? sql`${jobs.applicationDeadline} ASC NULLS LAST`
        : desc(jobs.publishedAt);
    const rows = await database
      .select({
        job: jobs,
        organizationName: organizations.name,
        evidenceStatus: publicOrganizationEvidenceStatus,
      })
      .from(jobs)
      .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
      .where(and(...conditions))
      .orderBy(orderBy, desc(jobs.id))
      .limit(filters.limit)
      .offset(filters.offset);
    return rows.map(toOpportunityRecord);
  },

  async getPublicOpportunity(id) {
    const database = requireDatabase();
    const [row] = await database
      .select({
        job: jobs,
        organizationName: organizations.name,
        evidenceStatus: publicOrganizationEvidenceStatus,
      })
      .from(jobs)
      .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
      .where(and(eq(jobs.id, id), publicOpportunityConditions()))
      .limit(1);
    return row ? toOpportunityRecord(row) : undefined;
  },

  async getCandidateApplicationProfile(userId) {
    const database = requireDatabase();
    const [row] = await database
      .select({
        profile: professionalProfiles,
        firstName: users.firstName,
        lastName: users.lastName,
      })
      .from(professionalProfiles)
      .innerJoin(users, eq(professionalProfiles.userId, users.id))
      .where(eq(professionalProfiles.userId, userId))
      .limit(1);
    return row ? { ...row.profile, firstName: row.firstName, lastName: row.lastName } : undefined;
  },

  async getCandidateApplications(userId) {
    const database = requireDatabase();
    const rows = await database.select().from(opportunityApplications)
      .where(eq(opportunityApplications.candidateUserId, userId))
      .orderBy(desc(opportunityApplications.submittedAt));
    return rows.map(toApplicationRecord);
  },

  async getCandidateApplication(userId, id) {
    const database = requireDatabase();
    const [application] = await database.select().from(opportunityApplications)
      .where(and(
        eq(opportunityApplications.id, id),
        eq(opportunityApplications.candidateUserId, userId),
      )).limit(1);
    return application ? toApplicationRecord(application) : undefined;
  },

  async createApplication(input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [jobRow] = await tx
        .select({
          job: jobs,
          organizationName: organizations.name,
        })
        .from(jobs)
        .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
        .where(and(eq(jobs.id, input.jobId), publicOpportunityConditions()))
        .for("share")
        .limit(1);
      if (!jobRow) return undefined;
      const consentAt = new Date();
      const [application] = await tx.insert(opportunityApplications).values({
        jobId: jobRow.job.id,
        organizationId: jobRow.job.organizationId!,
        candidateUserId: input.candidateUserId,
        status: "submitted",
        sharedSections: input.sharedSections,
        sharedProfile: input.sharedProfile,
        consentAt,
        consentVersion: input.consentVersion,
        retentionExpiresAt: new Date(consentAt.getTime() + APPLICATION_RETENTION_MS),
        recipientOrganizationName: jobRow.organizationName,
        opportunityTitle: jobRow.job.title,
        submittedAt: consentAt,
        statusUpdatedAt: consentAt,
      }).returning();
      await writeAudit(tx, {
        actorUserId: input.candidateUserId,
        organizationId: jobRow.job.organizationId,
        jobId: jobRow.job.id,
        applicationId: application.id,
        action: "application_submitted",
        details: { sharedSections: input.sharedSections, consentVersion: input.consentVersion },
      });
      return toApplicationRecord(application);
    });
  },

  async withdrawApplication(userId, id) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [application] = await tx.select().from(opportunityApplications)
        .where(and(
          eq(opportunityApplications.id, id),
          eq(opportunityApplications.candidateUserId, userId),
        )).for("update").limit(1);
      if (!application || !isApplicationTransitionAllowed(application.status as CandidateStatus, "withdrawn")) return undefined;
      const now = new Date();
      const [updated] = await tx.update(opportunityApplications).set({
        status: "withdrawn",
        statusUpdatedAt: now,
        withdrawnAt: now,
        retentionExpiresAt: new Date(Math.min(
          application.retentionExpiresAt.getTime(),
          now.getTime() + WITHDRAWN_APPLICATION_RETENTION_MS,
        )),
      }).where(eq(opportunityApplications.id, id)).returning();
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: application.organizationId,
        jobId: application.jobId,
        applicationId: id,
        action: "application_withdrawn",
      });
      return toApplicationRecord(updated);
    });
  },

  async getEmployerApplications(userId, jobId) {
    const database = requireDatabase();
    const authorizedJob = await getEmployerJob(
      database,
      userId,
      jobId,
      "organization.applications.read",
    );
    if (!authorizedJob) return undefined;
    const records = await database.select({ application: opportunityApplications })
      .from(opportunityApplications)
      .innerJoin(
        organizationMemberships,
        and(
          eq(organizationMemberships.organizationId, opportunityApplications.organizationId),
          eq(organizationMemberships.userId, userId),
          eq(organizationMemberships.status, "active"),
          inArray(
            organizationMemberships.role,
            rolesWithOrganizationPermission("organization.applications.read"),
          ),
        ),
      )
      .where(and(
        eq(opportunityApplications.jobId, jobId),
        eq(opportunityApplications.organizationId, authorizedJob.organizationId),
      ))
      .orderBy(desc(opportunityApplications.submittedAt));
    return Promise.all(records.map((row: { application: OpportunityApplication }) =>
      withApplicationNotes(database, row.application),
    ));
  },

  async getEmployerApplication(userId, id, permission = "organization.applications.read") {
    const database = requireDatabase();
    const application = await employerApplication(database, userId, id, permission);
    return application ? withApplicationNotes(database, application) : undefined;
  },

  async updateEmployerApplication(userId, id, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const application = await employerApplication(
        tx,
        userId,
        id,
        "organization.applications.manage",
      );
      if (!application || !isApplicationTransitionAllowed(application.status as CandidateStatus, input.status)) return undefined;
      const [updated] = await tx.update(opportunityApplications).set({
        status: input.status,
        candidateMessage: input.candidateMessage ?? null,
        statusUpdatedAt: new Date(),
      }).where(and(
        eq(opportunityApplications.id, id),
        eq(opportunityApplications.status, application.status),
      )).returning();
      if (!updated) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: application.organizationId,
        jobId: application.jobId,
        applicationId: id,
        action: "application_status_changed",
        details: { from: application.status, to: input.status },
      });
      return withApplicationNotes(tx, updated);
    });
  },

  async addEmployerApplicationNote(userId, id, body) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const application = await employerApplication(
        tx,
        userId,
        id,
        "organization.applications.manage",
      );
      if (!application) return false;
      await tx.insert(opportunityApplicationNotes).values({
        applicationId: id,
        authorUserId: userId,
        body,
      });
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId: application.organizationId,
        jobId: application.jobId,
        applicationId: id,
        action: "employer_note_added",
      });
      return true;
    });
  },

  async listOrganizationEvidence(userId, organizationId, limit) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.evidence.submit",
      )) return undefined;

      const rows = await tx.select({
        id: organizationEvidenceSubmissions.id,
        organizationId: organizationEvidenceSubmissions.organizationId,
        evidenceType: organizationEvidenceSubmissions.evidenceType,
        issuer: organizationEvidenceSubmissions.issuer,
        referenceCode: organizationEvidenceSubmissions.referenceCode,
        referenceUrl: organizationEvidenceSubmissions.referenceUrl,
        expiresAt: organizationEvidenceSubmissions.expiresAt,
        status: organizationEvidenceSubmissions.status,
        reviewerUserId: organizationEvidenceSubmissions.reviewerUserId,
        reviewNotes: organizationEvidenceSubmissions.reviewNotes,
        submittedAt: organizationEvidenceSubmissions.submittedAt,
        reviewedAt: organizationEvidenceSubmissions.reviewedAt,
        createdAt: organizationEvidenceSubmissions.createdAt,
        updatedAt: organizationEvidenceSubmissions.updatedAt,
      }).from(organizationEvidenceSubmissions)
        .where(eq(organizationEvidenceSubmissions.organizationId, organizationId))
        .orderBy(desc(organizationEvidenceSubmissions.submittedAt), desc(organizationEvidenceSubmissions.id))
        .limit(limit + 1);
      return {
        evidence: rows.slice(0, limit),
        hasMore: rows.length > limit,
      };
    });
  },

  async submitOrganizationEvidence(userId, organizationId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization) return { kind: "not_found" as const };
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.evidence.submit",
      )) return { kind: "not_found" as const };

      const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
      if (expiresAt && expiresAt.getTime() <= Date.now()) {
        return { kind: "invalid_expiry" as const };
      }

      const [activeSubmission] = await tx.select({ id: organizationEvidenceSubmissions.id })
        .from(organizationEvidenceSubmissions)
        .where(and(
          eq(organizationEvidenceSubmissions.organizationId, organizationId),
          inArray(organizationEvidenceSubmissions.status, ["submitted", "under_review"]),
        ))
        .limit(1);
      if (activeSubmission) return { kind: "conflict" as const };

      const now = new Date();
      const superseded = await tx.select({
        id: organizationEvidenceSubmissions.id,
        status: organizationEvidenceSubmissions.status,
      }).from(organizationEvidenceSubmissions)
        .where(and(
          eq(organizationEvidenceSubmissions.organizationId, organizationId),
          inArray(organizationEvidenceSubmissions.status, [
            "more_information_requested",
            "verified",
            "rejected",
            "expired",
          ]),
        ));
      if (superseded.length) {
        await tx.update(organizationEvidenceSubmissions)
          .set({ status: "superseded", updatedAt: now })
          .where(and(
            eq(organizationEvidenceSubmissions.organizationId, organizationId),
            inArray(organizationEvidenceSubmissions.status, [
              "more_information_requested",
              "verified",
              "rejected",
              "expired",
            ]),
          ));
      }
      for (const previous of superseded) {
        await writeAudit(tx, {
          actorUserId: userId,
          organizationId,
          action: "organization_evidence_superseded",
          details: { submissionId: previous.id, from: previous.status },
        });
      }

      const [evidence] = await tx.insert(organizationEvidenceSubmissions).values({
        organizationId,
        submittedBy: userId,
        evidenceType: input.evidenceType,
        issuer: input.issuer,
        referenceCode: input.referenceCode ?? null,
        referenceUrl: input.referenceUrl ?? null,
        expiresAt,
        status: "submitted",
      }).returning({
        id: organizationEvidenceSubmissions.id,
        organizationId: organizationEvidenceSubmissions.organizationId,
        evidenceType: organizationEvidenceSubmissions.evidenceType,
        issuer: organizationEvidenceSubmissions.issuer,
        referenceCode: organizationEvidenceSubmissions.referenceCode,
        referenceUrl: organizationEvidenceSubmissions.referenceUrl,
        expiresAt: organizationEvidenceSubmissions.expiresAt,
        status: organizationEvidenceSubmissions.status,
        reviewerUserId: organizationEvidenceSubmissions.reviewerUserId,
        reviewNotes: organizationEvidenceSubmissions.reviewNotes,
        submittedAt: organizationEvidenceSubmissions.submittedAt,
        reviewedAt: organizationEvidenceSubmissions.reviewedAt,
        createdAt: organizationEvidenceSubmissions.createdAt,
        updatedAt: organizationEvidenceSubmissions.updatedAt,
      });
      if (!evidence) return { kind: "not_found" as const };

      await tx.update(organizations).set({
        evidenceStatus: "submitted",
        evidenceExpiresAt: null,
        updatedAt: now,
      }).where(eq(organizations.id, organizationId));
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_evidence_submitted",
        details: { submissionId: evidence.id, evidenceType: input.evidenceType },
      });
      return { kind: "ok" as const, evidence };
    });
  },

  async listEvidenceForReview(status, limit, offset) {
    const database = requireDatabase();
    const conditions = status
      ? [eq(organizationEvidenceSubmissions.status, status)]
      : [];
    const rows = await database.select({
      id: organizationEvidenceSubmissions.id,
      organizationId: organizationEvidenceSubmissions.organizationId,
      organizationName: organizations.name,
      evidenceType: organizationEvidenceSubmissions.evidenceType,
      issuer: organizationEvidenceSubmissions.issuer,
      referenceCode: organizationEvidenceSubmissions.referenceCode,
      referenceUrl: organizationEvidenceSubmissions.referenceUrl,
      expiresAt: organizationEvidenceSubmissions.expiresAt,
      status: organizationEvidenceSubmissions.status,
      reviewerUserId: organizationEvidenceSubmissions.reviewerUserId,
      reviewNotes: organizationEvidenceSubmissions.reviewNotes,
      submittedAt: organizationEvidenceSubmissions.submittedAt,
      reviewedAt: organizationEvidenceSubmissions.reviewedAt,
      createdAt: organizationEvidenceSubmissions.createdAt,
      updatedAt: organizationEvidenceSubmissions.updatedAt,
    }).from(organizationEvidenceSubmissions)
      .innerJoin(organizations, eq(organizationEvidenceSubmissions.organizationId, organizations.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(asc(organizationEvidenceSubmissions.submittedAt), asc(organizationEvidenceSubmissions.id))
      .limit(limit + 1)
      .offset(offset);
    return {
      evidence: rows.slice(0, limit),
      hasMore: rows.length > limit,
    };
  },

  async reviewOrganizationEvidence(reviewerUserId, evidenceId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [scope] = await tx.select({
        organizationId: organizationEvidenceSubmissions.organizationId,
      }).from(organizationEvidenceSubmissions)
        .where(eq(organizationEvidenceSubmissions.id, evidenceId))
        .limit(1);
      if (!scope) return { kind: "not_found" as const };

      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, scope.organizationId))
        .limit(1)
        .for("update");
      if (!organization) return { kind: "not_found" as const };
      const [submission] = await tx.select({
        id: organizationEvidenceSubmissions.id,
        organizationId: organizationEvidenceSubmissions.organizationId,
        status: organizationEvidenceSubmissions.status,
        expiresAt: organizationEvidenceSubmissions.expiresAt,
      }).from(organizationEvidenceSubmissions)
        .where(eq(organizationEvidenceSubmissions.id, evidenceId))
        .limit(1)
        .for("update");
      if (!submission) return { kind: "not_found" as const };

      const [membership] = await tx.select({ id: organizationMemberships.id })
        .from(organizationMemberships)
        .where(and(
          eq(organizationMemberships.organizationId, submission.organizationId),
          eq(organizationMemberships.userId, reviewerUserId),
        ))
        .limit(1);
      if (membership) {
        await writeAudit(tx, {
          actorUserId: reviewerUserId,
          organizationId: submission.organizationId,
          action: "organization_evidence_review_denied",
          details: { submissionId: evidenceId, reason: "reviewer_is_organization_member" },
        });
        return { kind: "organization_member" as const };
      }

      const transitions: Record<string, readonly string[]> = {
        submitted: ["under_review", "more_information_requested", "verified", "rejected"],
        under_review: ["more_information_requested", "verified", "rejected"],
        more_information_requested: ["under_review", "verified", "rejected"],
        verified: ["expired"],
        rejected: [],
        expired: [],
        superseded: [],
      };
      if (!transitions[submission.status]?.includes(input.status)) {
        return { kind: "conflict" as const };
      }
      const expiry = submission.expiresAt?.getTime();
      if (input.status === "verified" && expiry !== undefined && expiry <= Date.now()) {
        return { kind: "invalid_expiry" as const };
      }
      if (input.status === "expired" && (expiry === undefined || expiry > Date.now())) {
        return { kind: "invalid_expiry" as const };
      }

      const now = new Date();
      const [evidence] = await tx.update(organizationEvidenceSubmissions).set({
        status: input.status,
        reviewerUserId,
        reviewNotes: input.reviewNotes ?? null,
        reviewedAt: now,
        updatedAt: now,
      }).where(eq(organizationEvidenceSubmissions.id, evidenceId)).returning({
        id: organizationEvidenceSubmissions.id,
        organizationId: organizationEvidenceSubmissions.organizationId,
        evidenceType: organizationEvidenceSubmissions.evidenceType,
        issuer: organizationEvidenceSubmissions.issuer,
        referenceCode: organizationEvidenceSubmissions.referenceCode,
        referenceUrl: organizationEvidenceSubmissions.referenceUrl,
        expiresAt: organizationEvidenceSubmissions.expiresAt,
        status: organizationEvidenceSubmissions.status,
        reviewerUserId: organizationEvidenceSubmissions.reviewerUserId,
        reviewNotes: organizationEvidenceSubmissions.reviewNotes,
        submittedAt: organizationEvidenceSubmissions.submittedAt,
        reviewedAt: organizationEvidenceSubmissions.reviewedAt,
        createdAt: organizationEvidenceSubmissions.createdAt,
        updatedAt: organizationEvidenceSubmissions.updatedAt,
      });
      if (!evidence) return { kind: "not_found" as const };

      await tx.update(organizations).set({
        evidenceStatus: input.status,
        evidenceExpiresAt: input.status === "verified" ? submission.expiresAt : null,
        updatedAt: now,
      }).where(eq(organizations.id, submission.organizationId));
      await writeAudit(tx, {
        actorUserId: reviewerUserId,
        organizationId: submission.organizationId,
        action: "organization_evidence_reviewed",
        details: { submissionId: evidenceId, from: submission.status, to: input.status },
      });
      return { kind: "ok" as const, evidence };
    });
  },

  async listOrganizationEvents(userId, organizationId, limit) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.events.manage",
      )) return undefined;
      const rows = await tx.select({
        id: events.id,
        title: events.title,
        description: events.description,
        type: events.type,
        location: events.location,
        startDate: events.startDate,
        endDate: events.endDate,
        prizePool: events.prizePool,
        registrationUrl: events.registrationUrl,
        imageUrl: events.imageUrl,
        status: events.status,
        isActive: events.isActive,
      }).from(events)
        .where(eq(events.organizationId, organizationId))
        .orderBy(desc(events.createdAt), desc(events.id))
        .limit(limit + 1);
      return { events: rows.slice(0, limit), hasMore: rows.length > limit };
    });
  },

  async listOrganizationContent(userId, organizationId, limit) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      if (!await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.content.manage",
      )) return undefined;
      const rows = await tx.select({
        id: content.id,
        title: content.title,
        description: content.description,
        type: content.type,
        category: content.category,
        content: content.content,
        imageUrl: content.imageUrl,
        videoUrl: content.videoUrl,
        promotionUrl: content.promotionUrl,
        externalLink: content.externalLink,
        status: content.status,
        isPublished: content.isPublished,
        createdAt: content.createdAt,
      }).from(content)
        .where(and(
          eq(content.organizationId, organizationId),
          eq(content.authorId, userId),
        ))
        .orderBy(desc(content.createdAt), desc(content.id))
        .limit(limit + 1);
      return { content: rows.slice(0, limit), hasMore: rows.length > limit };
    });
  },

  async createOrganizationEvent(userId, organizationId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.events.manage",
      )) return undefined;

      const [event] = await tx.insert(events).values({
        ...input,
        organizationId,
        organizerId: userId,
        participantCount: 0,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        isActive: true,
      }).returning();
      if (!event) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_event_created",
        details: { eventId: event.id, moderationStatus: "pending" },
      });
      return event as Event;
    });
  },

  async updateOrganizationEvent(userId, organizationId, eventId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.events.manage",
      )) return undefined;
      const [event] = await tx.select({
        id: events.id,
        status: events.status,
      }).from(events)
        .where(and(eq(events.id, eventId), eq(events.organizationId, organizationId)))
        .limit(1)
        .for("update");
      if (!event) return undefined;

      const [updated] = await tx.update(events).set({
        ...input,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        updatedAt: new Date(),
      }).where(and(
        eq(events.id, eventId),
        eq(events.organizationId, organizationId),
      )).returning();
      if (!updated) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_event_updated",
        details: { eventId, fromModerationStatus: event.status, moderationStatus: "pending", fields: Object.keys(input).sort() },
      });
      return updated as Event;
    });
  },

  async deleteOrganizationEvent(userId, organizationId, eventId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.events.manage",
      )) return undefined;
      const [event] = await tx.update(events).set({
        isActive: false,
        updatedAt: new Date(),
      }).where(and(
        eq(events.id, eventId),
        eq(events.organizationId, organizationId),
        eq(events.isActive, true),
      )).returning({ id: events.id });
      if (!event) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_event_archived",
        details: { eventId },
      });
      return true;
    });
  },

  async createOrganizationContent(userId, organizationId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.content.manage",
      )) return undefined;

      const [created] = await tx.insert(content).values({
        ...input,
        organizationId,
        authorId: userId,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        isPublished: false,
      }).returning();
      if (!created) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_content_created",
        details: { contentId: created.id, moderationStatus: "pending" },
      });
      return created as Content;
    });
  },

  async updateOrganizationContent(userId, organizationId, contentId, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.content.manage",
      )) return undefined;
      const [current] = await tx.select({
        id: content.id,
        authorId: content.authorId,
        status: content.status,
      }).from(content)
        .where(and(eq(content.id, contentId), eq(content.organizationId, organizationId)))
        .limit(1)
        .for("update");
      if (!current) return undefined;
      if (current.authorId !== userId) {
        await writeAudit(tx, {
          actorUserId: userId,
          organizationId,
          action: "organization_content_access_denied",
          details: { contentId, reason: "actor_is_not_author" },
        });
        return undefined;
      }

      const [updated] = await tx.update(content).set({
        ...input,
        status: "pending",
        rejectionReason: null,
        moderatedBy: null,
        moderatedAt: null,
        isPublished: false,
        updatedAt: new Date(),
      }).where(and(eq(content.id, contentId), eq(content.organizationId, organizationId)))
        .returning();
      if (!updated) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_content_updated",
        details: { contentId, fromModerationStatus: current.status, moderationStatus: "pending", fields: Object.keys(input).sort() },
      });
      return updated as Content;
    });
  },

  async deleteOrganizationContent(userId, organizationId, contentId) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.content.manage",
      )) return undefined;
      const [current] = await tx.select({
        authorId: content.authorId,
      }).from(content)
        .where(and(eq(content.id, contentId), eq(content.organizationId, organizationId)))
        .limit(1)
        .for("update");
      if (!current) return undefined;
      if (current.authorId !== userId) {
        await writeAudit(tx, {
          actorUserId: userId,
          organizationId,
          action: "organization_content_access_denied",
          details: { contentId, reason: "actor_is_not_author" },
        });
        return undefined;
      }
      const [updated] = await tx.update(content).set({
        isPublished: false,
        updatedAt: new Date(),
      }).where(and(eq(content.id, contentId), eq(content.organizationId, organizationId)))
        .returning({ id: content.id });
      if (!updated) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: "organization_content_unpublished",
        details: { contentId },
      });
      return true;
    });
  },

  async setOrganizationContentPublished(userId, organizationId, contentId, published) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const [organization] = await tx.select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .limit(1)
        .for("update");
      if (!organization || !await requireOrganizationPermission(
        tx,
        userId,
        organizationId,
        "organization.content.manage",
      )) return undefined;
      const [current] = await tx.select({
        authorId: content.authorId,
        status: content.status,
        isPublished: content.isPublished,
      }).from(content)
        .where(and(eq(content.id, contentId), eq(content.organizationId, organizationId)))
        .limit(1)
        .for("update");
      if (!current) return undefined;
      if (current.authorId !== userId) {
        await writeAudit(tx, {
          actorUserId: userId,
          organizationId,
          action: "organization_content_access_denied",
          details: { contentId, reason: "actor_is_not_author" },
        });
        return undefined;
      }
      if (published && current.status !== "approved") {
        await writeAudit(tx, {
          actorUserId: userId,
          organizationId,
          action: "organization_content_publication_denied",
          details: { contentId, reason: "moderation_not_approved" },
        });
        return undefined;
      }
      if (current.isPublished === published) return true;
      const [updated] = await tx.update(content).set({
        isPublished: published,
        updatedAt: new Date(),
      }).where(and(
        eq(content.id, contentId),
        eq(content.organizationId, organizationId),
        eq(content.authorId, userId),
        ...(published ? [eq(content.status, "approved")] : []),
      )).returning({ id: content.id });
      if (!updated) return undefined;
      await writeAudit(tx, {
        actorUserId: userId,
        organizationId,
        action: published ? "organization_content_published" : "organization_content_unpublished",
        details: { contentId },
      });
      return true;
    });
  },

  async getPublicOrganizationAttributions(organizationIds) {
    const uniqueIds = Array.from(new Set(organizationIds)).slice(0, 500);
    if (!uniqueIds.length) return {};
    const database = requireDatabase();
    const rows = await database.select({
      id: organizations.id,
      name: organizations.name,
    }).from(organizations)
      .where(and(
        inArray(organizations.id, uniqueIds),
        eq(organizations.publicProfileEnabled, true),
      ));
    return Object.fromEntries(rows.map((organization: { id: string; name: string }) => [
      organization.id,
      organization.name,
    ]));
  },
};

export async function purgeExpiredOpportunityApplications(): Promise<number> {
  const database = requireDatabase();
  return database.transaction(async (tx: any) => {
    let totalDeleted = 0;
    while (true) {
      const expired = await tx.select({ id: opportunityApplications.id })
        .from(opportunityApplications)
        .where(lte(opportunityApplications.retentionExpiresAt, new Date()))
        .orderBy(asc(opportunityApplications.retentionExpiresAt))
        .limit(500)
        .for("update");
      if (expired.length === 0) return totalDeleted;
      const ids = expired.map((row: { id: number }) => row.id);
      await tx.delete(opportunityAuditEvents)
        .where(inArray(opportunityAuditEvents.applicationId, ids));
      const deleted = await tx.delete(opportunityApplications)
        .where(inArray(opportunityApplications.id, ids))
        .returning({ id: opportunityApplications.id });
      totalDeleted += deleted.length;
    }
  });
}
