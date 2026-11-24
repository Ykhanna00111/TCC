import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import type {
  ProfessionalCertification,
  ProfessionalEducation,
  ProfessionalExperience,
  ProfessionalProject,
  ProfessionalSkill,
  OwnerProfessionalProfile,
  ProfessionalProfile,
} from "@shared/schema";
import { professionalProfileUpdateSchema } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type ProfileDraft = Omit<
  ProfessionalProfile,
  "id" | "userId" | "skillSearch" | "createdAt" | "updatedAt"
>;
type ProfileSection = "skills" | "experience" | "education" | "certifications" | "projects";
type VisibilityKey = "showSkills" | "showExperience" | "showEducation" | "showCertifications" | "showProjects";

function createDraft(profile?: OwnerProfessionalProfile | null): ProfileDraft {
  return {
    headline: profile?.headline ?? null,
    bio: profile?.bio ?? null,
    avatarUrl: profile?.avatarUrl ?? null,
    location: profile?.location ?? null,
    professionalStatus: profile?.professionalStatus ?? null,
    specialization: profile?.specialization ?? null,
    experienceLevel: profile?.experienceLevel ?? null,
    isDiscoverable: profile?.isDiscoverable ?? false,
    showSkills: profile?.showSkills ?? false,
    showExperience: profile?.showExperience ?? false,
    showEducation: profile?.showEducation ?? false,
    showCertifications: profile?.showCertifications ?? false,
    showProjects: profile?.showProjects ?? false,
    contactEmail: profile?.contactEmail ?? null,
    showContactInfo: profile?.showContactInfo ?? false,
    skills: profile?.skills ?? [],
    experience: profile?.experience ?? [],
    education: profile?.education ?? [],
    certifications: profile?.certifications ?? [],
    projects: profile?.projects ?? [],
  };
}

function updateAt<T>(items: T[], index: number, patch: Partial<T>): T[] {
  return items.map((item, currentIndex) =>
    currentIndex === index ? { ...item, ...patch } : item,
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  help,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  help?: string;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={help ? `${id}-help` : undefined}
      />
      {help && <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  help,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={help ? `${id}-help` : undefined}
      />
      {help && <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}

function VisibilityControl({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <div className="space-y-1">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium">{label}</label>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle><h2>{title}</h2></CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">{children}</CardContent>
    </Card>
  );
}

export default function ProfessionalProfilePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<ProfileDraft>(() => createDraft());
  const [validationMessage, setValidationMessage] = useState("");

  const profileQuery = useQuery<{ profile: OwnerProfessionalProfile | null }>({
    queryKey: ["/api/professional-profile/me"],
  });

  useEffect(() => {
    if (profileQuery.data) setDraft(createDraft(profileQuery.data.profile));
  }, [profileQuery.data]);

  const saveMutation = useMutation({
    mutationFn: async (data: ProfileDraft) => {
      const payload = {
        ...data,
        headline: data.headline?.trim() || null,
        bio: data.bio?.trim() || null,
        avatarUrl: data.avatarUrl?.trim() || null,
        location: data.location?.trim() || null,
        professionalStatus: data.professionalStatus || null,
        specialization: data.specialization?.trim() || null,
        experienceLevel: data.experienceLevel || null,
        contactEmail: data.contactEmail?.trim() || null,
      };
      const parsed = professionalProfileUpdateSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Check the profile fields and try again.");
      }
      const response = await apiRequest("PATCH", "/api/professional-profile/me", parsed.data);
      return (await response.json()).profile as OwnerProfessionalProfile;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(["/api/professional-profile/me"], { profile });
      setValidationMessage("");
      toast({ title: "Professional profile saved" });
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Unable to save profile.";
      setValidationMessage(message);
      toast({ title: "Profile was not saved", description: message, variant: "destructive" });
    },
  });

  function updateSection<K extends ProfileSection>(section: K, value: ProfileDraft[K]) {
    setDraft((current) => ({ ...current, [section]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationMessage("");
    saveMutation.mutate(draft);
  }

  if (profileQuery.isLoading) {
    return <main className="mx-auto max-w-5xl px-gutter py-12" role="status">Loading your professional profile…</main>;
  }

  if (profileQuery.isError) {
    return (
      <main className="mx-auto max-w-5xl px-gutter py-12">
        <p role="alert" className="text-destructive">Unable to load your professional profile.</p>
        <Button className="mt-4" variant="outline" onClick={() => profileQuery.refetch()}>Try again</Button>
      </main>
    );
  }

  const setText = (key: "headline" | "bio" | "avatarUrl" | "location" | "specialization" | "contactEmail", value: string) => {
    setDraft((current) => ({ ...current, [key]: value || null }));
  };

  const addItem = (section: ProfileSection) => {
    const emptyItems: Record<ProfileSection, ProfileDraft[ProfileSection][number]> = {
      skills: { name: "", category: null, description: null } satisfies ProfessionalSkill,
      experience: {
        title: "",
        organization: "",
        employmentType: null,
        location: null,
        startDate: "",
        endDate: null,
        isCurrent: false,
        description: null,
        evidenceUrl: null,
      } satisfies ProfessionalExperience,
      education: {
        institution: "",
        qualification: "",
        fieldOfStudy: null,
        startDate: null,
        endDate: null,
        evidenceUrl: null,
      } satisfies ProfessionalEducation,
      certifications: {
        name: "",
        issuer: "",
        issueDate: null,
        expiryDate: null,
        credentialId: null,
        credentialUrl: null,
        evidenceUrl: null,
      } satisfies ProfessionalCertification,
      projects: {
        name: "",
        description: "",
        role: null,
        technologies: [],
        projectUrl: null,
        evidenceUrl: null,
      } satisfies ProfessionalProject,
    };
    updateSection(section, [...draft[section], emptyItems[section]] as ProfileDraft[typeof section]);
  };

  const removeItem = (section: ProfileSection, index: number) => {
    updateSection(section, draft[section].filter((_, itemIndex) => itemIndex !== index) as ProfileDraft[typeof section]);
  };

  const setVisibility = (key: VisibilityKey, checked: boolean) => {
    setDraft((current) => ({ ...current, [key]: checked }));
  };

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-gutter py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="ghost" size="sm" asChild className="mb-2 -ml-3">
            <Link href="/profile"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Account settings</Link>
          </Button>
          <h1 className="text-3xl font-semibold tracking-tight">Professional profile</h1>
          <p className="mt-2 text-muted-foreground">Build a professional identity for the cybersecurity community.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><Link href="/professionals">Discover professionals</Link></Button>
          {profileQuery.data?.profile?.isDiscoverable && (
            <Button variant="outline" asChild>
              <Link href={`/professionals/${encodeURIComponent(profileQuery.data.profile.userId)}`}>Preview public profile</Link>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle><h2>Privacy and discovery</h2></CardTitle>
          <CardDescription>Your profile is private until you choose to make it discoverable. Each section is controlled separately.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <VisibilityControl
            id="profile-discoverable"
            label="Include my profile in professional discovery"
            description="When enabled, your account display name, headline, biography, location, status, specialization, and experience level may appear publicly."
            checked={draft.isDiscoverable}
            onChange={(checked) => setDraft((current) => ({ ...current, isDiscoverable: checked }))}
          />
          <div className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
            {([
              ["showSkills", "Skills", "Show your self-reported skills."],
              ["showExperience", "Experience", "Show roles and organizations you enter."],
              ["showEducation", "Education", "Show institutions and qualifications."],
              ["showCertifications", "Certifications", "Show certification names and issuers. Credential IDs, credential URLs, and evidence references remain private."],
              ["showProjects", "Projects", "Show projects and optional HTTPS project links."],
            ] as const).map(([key, label, description]) => (
              <VisibilityControl
                key={key}
                id={`visibility-${key}`}
                label={`Show ${label.toLowerCase()} publicly`}
                description={description}
                checked={draft[key]}
                onChange={(checked) => setVisibility(key, checked)}
              />
            ))}
          </div>
          <div className="space-y-4 border-t border-border pt-5">
            <VisibilityControl
              id="visibility-contact"
              label="Share a separate professional contact email"
              description="This is never copied from your account email. It is included only when discovery and this setting are both enabled."
              checked={draft.showContactInfo}
              onChange={(checked) => setDraft((current) => ({ ...current, showContactInfo: checked }))}
            />
            <div className="max-w-md">
              <Field
                id="professional-contact-email"
                label="Professional contact email (optional)"
                type="email"
                value={draft.contactEmail ?? ""}
                onChange={(value) => setText("contactEmail", value)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <form className="space-y-6" onSubmit={handleSubmit}>
        <SectionCard title="Identity" description="Keep private contact details out of your public biography.">
          <Field id="professional-headline" label="Professional headline" value={draft.headline ?? ""} onChange={(value) => setText("headline", value)} />
          <TextField id="professional-bio" label="Biography" value={draft.bio ?? ""} onChange={(value) => setText("bio", value)} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="professional-avatar-url" label="Profile image URL" value={draft.avatarUrl ?? ""} onChange={(value) => setText("avatarUrl", value)} help="Optional HTTPS image URL. The server does not fetch or validate the remote image." />
            <Field id="professional-location" label="City or region" value={draft.location ?? ""} onChange={(value) => setText("location", value)} help="Use a broad location only; do not enter a street address." />
            <div className="space-y-2">
              <label htmlFor="professional-status" className="text-sm font-medium">Current status or interest</label>
              <select id="professional-status" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={draft.professionalStatus ?? ""} onChange={(event) => setDraft((current) => ({ ...current, professionalStatus: event.target.value || null }))}>
                <option value="">Not specified</option>
                <option value="student">Student</option>
                <option value="early-career">Emerging professional</option>
                <option value="employed">Employed</option>
                <option value="open-to-opportunities">Open to opportunities</option>
                <option value="career-switcher">Career switcher</option>
                <option value="independent">Independent practitioner</option>
                <option value="other">Other</option>
              </select>
            </div>
            <Field id="professional-specialization" label="Specialization" value={draft.specialization ?? ""} onChange={(value) => setText("specialization", value)} />
            <div className="space-y-2">
              <label htmlFor="professional-experience-level" className="text-sm font-medium">Experience level</label>
              <select id="professional-experience-level" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={draft.experienceLevel ?? ""} onChange={(event) => setDraft((current) => ({ ...current, experienceLevel: event.target.value || null }))}>
                <option value="">Not specified</option>
                <option value="entry">Entry</option>
                <option value="early-career">Early career</option>
                <option value="mid">Mid-level</option>
                <option value="senior">Senior</option>
                <option value="lead">Lead</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Skills" description="Skills are self-reported; listing a skill does not mean it has been verified.">
          {draft.skills.map((skill, index) => (
            <div key={index} className="grid gap-3 rounded-md border border-border p-4 sm:grid-cols-2">
              <Field id={`skill-name-${index}`} label="Skill" value={skill.name} onChange={(name) => updateSection("skills", updateAt(draft.skills, index, { name }))} />
              <Field id={`skill-category-${index}`} label="Specialization or category" value={skill.category ?? ""} onChange={(category) => updateSection("skills", updateAt(draft.skills, index, { category: category || null }))} />
              <div className="sm:col-span-2">
                <Field id={`skill-description-${index}`} label="Context (optional)" value={skill.description ?? ""} onChange={(description) => updateSection("skills", updateAt(draft.skills, index, { description: description || null }))} />
              </div>
              <Button type="button" variant="ghost" size="sm" className="w-fit text-destructive" onClick={() => removeItem("skills", index)} aria-label={`Remove skill ${index + 1}`}><Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />Remove</Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => addItem("skills")}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add skill</Button>
        </SectionCard>

        <SectionCard title="Experience" description="Role history is self-reported. Evidence links are private references and are not reviewed automatically.">
          {draft.experience.map((entry, index) => (
            <div key={index} className="space-y-4 rounded-md border border-border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`experience-title-${index}`} label="Role or title" value={entry.title} onChange={(title) => updateSection("experience", updateAt(draft.experience, index, { title }))} />
                <Field id={`experience-organization-${index}`} label="Organization" value={entry.organization} onChange={(organization) => updateSection("experience", updateAt(draft.experience, index, { organization }))} />
                <div className="space-y-2">
                  <label htmlFor={`experience-type-${index}`} className="text-sm font-medium">Employment type</label>
                  <select id={`experience-type-${index}`} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" value={entry.employmentType ?? ""} onChange={(event) => updateSection("experience", updateAt(draft.experience, index, { employmentType: (event.target.value || null) as ProfessionalExperience["employmentType"] }))}>
                    <option value="">Not specified</option>
                    <option value="full-time">Full-time</option><option value="part-time">Part-time</option>
                    <option value="contract">Contract</option><option value="internship">Internship</option>
                    <option value="self-employed">Self-employed</option><option value="other">Other</option>
                  </select>
                </div>
                <Field id={`experience-location-${index}`} label="City or region (optional)" value={entry.location ?? ""} onChange={(location) => updateSection("experience", updateAt(draft.experience, index, { location: location || null }))} />
                <Field id={`experience-start-${index}`} label="Start date" type="date" value={entry.startDate} onChange={(startDate) => updateSection("experience", updateAt(draft.experience, index, { startDate }))} />
                <Field id={`experience-end-${index}`} label="End date" type="date" value={entry.endDate ?? ""} onChange={(endDate) => updateSection("experience", updateAt(draft.experience, index, { endDate: endDate || null }))} />
                <Field id={`experience-evidence-${index}`} label="Evidence reference URL (optional)" value={entry.evidenceUrl ?? ""} onChange={(evidenceUrl) => updateSection("experience", updateAt(draft.experience, index, { evidenceUrl: evidenceUrl || null }))} />
              </div>
              <VisibilityControl id={`experience-current-${index}`} label="This is my current role" description="Current roles cannot have an end date." checked={entry.isCurrent} onChange={(isCurrent) => updateSection("experience", updateAt(draft.experience, index, { isCurrent, endDate: isCurrent ? null : entry.endDate }))} />
              <TextField id={`experience-description-${index}`} label="Responsibilities and contributions (optional)" value={entry.description ?? ""} onChange={(description) => updateSection("experience", updateAt(draft.experience, index, { description: description || null }))} />
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => removeItem("experience", index)} aria-label={`Remove experience ${index + 1}`}><Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />Remove experience</Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => addItem("experience")}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add experience</Button>
        </SectionCard>

        <SectionCard title="Education" description="Education details and supporting references are self-reported.">
          {draft.education.map((entry, index) => (
            <div key={index} className="space-y-4 rounded-md border border-border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`education-institution-${index}`} label="Institution" value={entry.institution} onChange={(institution) => updateSection("education", updateAt(draft.education, index, { institution }))} />
                <Field id={`education-qualification-${index}`} label="Qualification" value={entry.qualification} onChange={(qualification) => updateSection("education", updateAt(draft.education, index, { qualification }))} />
                <Field id={`education-field-${index}`} label="Field of study (optional)" value={entry.fieldOfStudy ?? ""} onChange={(fieldOfStudy) => updateSection("education", updateAt(draft.education, index, { fieldOfStudy: fieldOfStudy || null }))} />
                <Field id={`education-start-${index}`} label="Start date (optional)" type="date" value={entry.startDate ?? ""} onChange={(startDate) => updateSection("education", updateAt(draft.education, index, { startDate: startDate || null }))} />
                <Field id={`education-end-${index}`} label="End date (optional)" type="date" value={entry.endDate ?? ""} onChange={(endDate) => updateSection("education", updateAt(draft.education, index, { endDate: endDate || null }))} />
                <Field id={`education-evidence-${index}`} label="Evidence reference URL (optional)" value={entry.evidenceUrl ?? ""} onChange={(evidenceUrl) => updateSection("education", updateAt(draft.education, index, { evidenceUrl: evidenceUrl || null }))} />
              </div>
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => removeItem("education", index)} aria-label={`Remove education ${index + 1}`}><Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />Remove education</Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => addItem("education")}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add education</Button>
        </SectionCard>

        <SectionCard title="Certifications" description="A credential or evidence reference is not independently verified by this platform. Credential identifiers and URLs are never public.">
          {draft.certifications.map((entry, index) => (
            <div key={index} className="space-y-4 rounded-md border border-border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`certification-name-${index}`} label="Certification" value={entry.name} onChange={(name) => updateSection("certifications", updateAt(draft.certifications, index, { name }))} />
                <Field id={`certification-issuer-${index}`} label="Issuing organization" value={entry.issuer} onChange={(issuer) => updateSection("certifications", updateAt(draft.certifications, index, { issuer }))} />
                <Field id={`certification-issued-${index}`} label="Issue date (optional)" type="date" value={entry.issueDate ?? ""} onChange={(issueDate) => updateSection("certifications", updateAt(draft.certifications, index, { issueDate: issueDate || null }))} />
                <Field id={`certification-expiry-${index}`} label="Expiry date (optional)" type="date" value={entry.expiryDate ?? ""} onChange={(expiryDate) => updateSection("certifications", updateAt(draft.certifications, index, { expiryDate: expiryDate || null }))} />
                <Field id={`certification-id-${index}`} label="Credential identifier (private)" value={entry.credentialId ?? ""} onChange={(credentialId) => updateSection("certifications", updateAt(draft.certifications, index, { credentialId: credentialId || null }))} />
                <Field id={`certification-url-${index}`} label="Credential URL (private)" value={entry.credentialUrl ?? ""} onChange={(credentialUrl) => updateSection("certifications", updateAt(draft.certifications, index, { credentialUrl: credentialUrl || null }))} />
                <Field id={`certification-evidence-${index}`} label="Evidence reference URL (optional)" value={entry.evidenceUrl ?? ""} onChange={(evidenceUrl) => updateSection("certifications", updateAt(draft.certifications, index, { evidenceUrl: evidenceUrl || null }))} />
              </div>
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => removeItem("certifications", index)} aria-label={`Remove certification ${index + 1}`}><Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />Remove certification</Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => addItem("certifications")}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add certification</Button>
        </SectionCard>

        <SectionCard title="Projects and contributions" description="A project link or evidence reference is not proof of authorship.">
          {draft.projects.map((entry, index) => (
            <div key={index} className="space-y-4 rounded-md border border-border p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`project-name-${index}`} label="Project" value={entry.name} onChange={(name) => updateSection("projects", updateAt(draft.projects, index, { name }))} />
                <Field id={`project-role-${index}`} label="Role or contribution (optional)" value={entry.role ?? ""} onChange={(role) => updateSection("projects", updateAt(draft.projects, index, { role: role || null }))} />
                <Field id={`project-url-${index}`} label="Public project URL (optional)" value={entry.projectUrl ?? ""} onChange={(projectUrl) => updateSection("projects", updateAt(draft.projects, index, { projectUrl: projectUrl || null }))} />
                <Field id={`project-evidence-${index}`} label="Evidence reference URL (optional)" value={entry.evidenceUrl ?? ""} onChange={(evidenceUrl) => updateSection("projects", updateAt(draft.projects, index, { evidenceUrl: evidenceUrl || null }))} />
                <Field id={`project-technologies-${index}`} label="Technologies (comma separated)" value={entry.technologies.join(", ")} onChange={(value) => updateSection("projects", updateAt(draft.projects, index, { technologies: value.split(",").map((technology) => technology.trim()).filter(Boolean) }))} />
              </div>
              <TextField id={`project-description-${index}`} label="Description" value={entry.description} onChange={(description) => updateSection("projects", updateAt(draft.projects, index, { description }))} />
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => removeItem("projects", index)} aria-label={`Remove project ${index + 1}`}><Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />Remove project</Button>
            </div>
          ))}
          <Button type="button" variant="outline" onClick={() => addItem("projects")}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add project</Button>
        </SectionCard>

        {validationMessage && <p role="alert" className="text-sm text-destructive">{validationMessage}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-muted-foreground">Evidence references are stored for your profile only. They are not reviewed or fetched. No profile claim is independently verified.</p>
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? "Saving…" : "Save professional profile"}
          </Button>
        </div>
      </form>
    </main>
  );
}
