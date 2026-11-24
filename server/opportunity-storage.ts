import {
  jobs,
  organizations,
  organizationMemberships,
  opportunityApplications,
  opportunityApplicationNotes,
  opportunityAuditEvents,
  professionalProfiles,
  users,
  type OpportunityApplication,
  type OpportunityInput,
} from "@shared/schema";
import { and, asc, desc, eq, gt, ilike, inArray, isNotNull, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "./db";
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

function toOpportunityRecord(row: {
  job: typeof jobs.$inferSelect;
  organizationName: string;
  evidenceStatus: "unverified";
}): OpportunityRecord {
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
    organizationEvidenceStatus: row.evidenceStatus,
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

async function hasOrganizationMembership(executor: any, userId: string, organizationId: string) {
  const [membership] = await executor
    .select({ id: organizationMemberships.id })
    .from(organizationMemberships)
    .where(and(
      eq(organizationMemberships.userId, userId),
      eq(organizationMemberships.organizationId, organizationId),
      eq(organizationMemberships.status, "active"),
    ))
    .limit(1);
  return Boolean(membership);
}

async function getEmployerJob(executor: any, userId: string, jobId: number) {
  const [row] = await executor
    .select({
      job: jobs,
      organizationName: organizations.name,
      evidenceStatus: organizations.evidenceStatus,
    })
    .from(jobs)
    .innerJoin(organizations, eq(jobs.organizationId, organizations.id))
    .innerJoin(organizationMemberships, eq(organizationMemberships.organizationId, organizations.id))
    .where(and(
      eq(jobs.id, jobId),
      eq(organizationMemberships.userId, userId),
      eq(organizationMemberships.status, "active"),
    ))
    .limit(1);
  return row ? toOpportunityRecord(row) : undefined;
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

async function employerApplication(executor: any, userId: string, applicationId: number) {
  const [row] = await executor
    .select({ application: opportunityApplications })
    .from(opportunityApplications)
    .innerJoin(
      organizationMemberships,
      and(
        eq(organizationMemberships.organizationId, opportunityApplications.organizationId),
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.status, "active"),
      ),
    )
    .where(eq(opportunityApplications.id, applicationId))
    .limit(1);
  return row?.application as OpportunityApplication | undefined;
}

export const opportunityStorage: OpportunityStorage = {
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
    return database
      .select({
        id: organizations.id,
        name: organizations.name,
        website: organizations.website,
        evidenceStatus: organizations.evidenceStatus,
        role: organizationMemberships.role,
      })
      .from(organizationMemberships)
      .innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id))
      .where(and(
        eq(organizationMemberships.userId, userId),
        eq(organizationMemberships.status, "active"),
      ))
      .orderBy(asc(organizations.name));
  },

  async createOpportunity(userId, organizationId, input: OpportunityInput) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      if (!await hasOrganizationMembership(tx, userId, organizationId)) return undefined;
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
        evidenceStatus: organization.evidenceStatus as "unverified",
      });
    });
  },

  async updateOpportunity(userId, id, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const existing = await getEmployerJob(tx, userId, id);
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
        evidenceStatus: org.evidenceStatus as "unverified",
      });
    });
  },

  async transitionOpportunity(userId, id, nextStatus) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const existing = await getEmployerJob(tx, userId, id);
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
        evidenceStatus: org.evidenceStatus as "unverified",
      });
    });
  },

  async listEmployerOpportunities(userId, organizationId) {
    const database = requireDatabase();
    const conditions = [
      eq(organizationMemberships.userId, userId),
      eq(organizationMemberships.status, "active"),
    ];
    if (organizationId) conditions.push(eq(organizations.id, organizationId));
    const rows = await database
      .select({
        job: jobs,
        organizationName: organizations.name,
        evidenceStatus: organizations.evidenceStatus,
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
        evidenceStatus: organizations.evidenceStatus,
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
        evidenceStatus: organizations.evidenceStatus,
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
    const authorizedJob = await getEmployerJob(database, userId, jobId);
    if (!authorizedJob) return undefined;
    const records = await database.select().from(opportunityApplications)
      .where(and(
        eq(opportunityApplications.jobId, jobId),
        eq(opportunityApplications.organizationId, authorizedJob.organizationId),
      ))
      .orderBy(desc(opportunityApplications.submittedAt));
    return Promise.all(records.map((record: OpportunityApplication) => withApplicationNotes(database, record)));
  },

  async getEmployerApplication(userId, id) {
    const database = requireDatabase();
    const application = await employerApplication(database, userId, id);
    return application ? withApplicationNotes(database, application) : undefined;
  },

  async updateEmployerApplication(userId, id, input) {
    const database = requireDatabase();
    return database.transaction(async (tx: any) => {
      const application = await employerApplication(tx, userId, id);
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
      const application = await employerApplication(tx, userId, id);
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
