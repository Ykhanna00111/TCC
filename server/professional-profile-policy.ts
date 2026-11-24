import type {
  OwnerProfessionalProfile,
  ProfessionalProfile,
} from "@shared/schema";
import type {
  ProfessionalProfileWithOwner,
} from "./storage";

type ClaimStatus = "Self-reported" | "Evidence submitted · not reviewed";

function claimStatus(evidenceUrl: string | null): ClaimStatus {
  return evidenceUrl
    ? "Evidence submitted · not reviewed"
    : "Self-reported";
}

export function toOwnerProfessionalProfile(
  profile: ProfessionalProfile,
): OwnerProfessionalProfile {
  const { skillSearch: _skillSearch, ...ownerProfile } = profile;
  return ownerProfile;
}

export function toPublicProfessionalProfile(profile: ProfessionalProfileWithOwner) {
  if (!profile.isDiscoverable) return null;

  const displayName = [profile.firstName, profile.lastName]
    .filter((name): name is string => Boolean(name?.trim()))
    .join(" ") || "CyberConnect member";

  return {
    userId: profile.userId,
    displayName,
    headline: profile.headline,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    location: profile.location,
    professionalStatus: profile.professionalStatus,
    specialization: profile.specialization,
    experienceLevel: profile.experienceLevel,
    ...(profile.showSkills ? {
      skills: profile.skills.map(({ name, category, description }) => ({
        name,
        category,
        description,
        claimStatus: "Self-reported" as const,
      })),
    } : {}),
    ...(profile.showExperience ? {
      experience: profile.experience.map(({
        title,
        organization,
        employmentType,
        location,
        startDate,
        endDate,
        isCurrent,
        description,
        evidenceUrl,
      }) => ({
        title,
        organization,
        employmentType,
        location,
        startDate,
        endDate,
        isCurrent,
        description,
        claimStatus: claimStatus(evidenceUrl),
      })),
    } : {}),
    ...(profile.showEducation ? {
      education: profile.education.map(({
        institution,
        qualification,
        fieldOfStudy,
        startDate,
        endDate,
        evidenceUrl,
      }) => ({
        institution,
        qualification,
        fieldOfStudy,
        startDate,
        endDate,
        claimStatus: claimStatus(evidenceUrl),
      })),
    } : {}),
    ...(profile.showCertifications ? {
      certifications: profile.certifications.map(({
        name,
        issuer,
        issueDate,
        expiryDate,
        evidenceUrl,
      }) => ({
        name,
        issuer,
        issueDate,
        expiryDate,
        claimStatus: claimStatus(evidenceUrl),
      })),
    } : {}),
    ...(profile.showProjects ? {
      projects: profile.projects.map(({
        name,
        description,
        role,
        technologies,
        projectUrl,
        evidenceUrl,
      }) => ({
        name,
        description,
        role,
        technologies,
        projectUrl,
        claimStatus: claimStatus(evidenceUrl),
      })),
    } : {}),
    ...(profile.showContactInfo && profile.contactEmail
      ? { contactEmail: profile.contactEmail }
      : {}),
  };
}
