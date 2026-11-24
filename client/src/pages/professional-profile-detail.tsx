import { useQuery } from "@tanstack/react-query";
import { Link, useRoute } from "wouter";
import { ArrowLeft, BriefcaseBusiness, GraduationCap, ShieldCheck, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface Claim {
  claimStatus: "Self-reported" | "Evidence submitted · not reviewed";
}

interface PublicProfessionalProfile {
  userId: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  avatarUrl: string | null;
  location: string | null;
  professionalStatus: string | null;
  specialization: string | null;
  experienceLevel: string | null;
  contactEmail?: string;
  skills?: Array<Claim & { name: string; category: string | null; description: string | null }>;
  experience?: Array<Claim & {
    title: string;
    organization: string;
    employmentType: string | null;
    location: string | null;
    startDate: string;
    endDate: string | null;
    isCurrent: boolean;
    description: string | null;
  }>;
  education?: Array<Claim & {
    institution: string;
    qualification: string;
    fieldOfStudy: string | null;
    startDate: string | null;
    endDate: string | null;
  }>;
  certifications?: Array<Claim & {
    name: string;
    issuer: string;
    issueDate: string | null;
    expiryDate: string | null;
  }>;
  projects?: Array<Claim & {
    name: string;
    description: string;
    role: string | null;
    technologies: string[];
    projectUrl: string | null;
  }>;
}

interface ProfileResponse {
  profile: PublicProfessionalProfile;
}

function formatPeriod(startDate: string | null, endDate: string | null, current = false) {
  const start = startDate ? startDate.slice(0, 7) : "";
  const end = current ? "Present" : endDate ? endDate.slice(0, 7) : "";
  return [start, end].filter(Boolean).join(" – ");
}

function ClaimLabel({ claimStatus }: Claim) {
  return <span className="text-xs text-muted-foreground">{claimStatus}</span>;
}

export default function ProfessionalProfileDetailPage() {
  const [matched, params] = useRoute("/professionals/:userId");
  const userId = matched ? params?.userId : undefined;
  const profileQuery = useQuery<ProfileResponse>({
    queryKey: [userId ? `/api/professionals/${encodeURIComponent(userId)}` : "/api/professionals/invalid"],
    enabled: Boolean(userId),
  });

  if (profileQuery.isLoading) {
    return <main className="mx-auto max-w-4xl px-gutter py-12" role="status">Loading public profile…</main>;
  }

  if (profileQuery.isError || !profileQuery.data?.profile) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-gutter py-12">
        <p role="alert">This profile is unavailable or is not public.</p>
        <Button variant="outline" asChild><Link href="/professionals"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Back to professionals</Link></Button>
      </main>
    );
  }

  const profile = profileQuery.data.profile;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-gutter py-8">
      <Button variant="ghost" size="sm" asChild className="-ml-3">
        <Link href="/professionals"><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Professional directory</Link>
      </Button>

      <Card>
        <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start">
          {profile.avatarUrl ? (
            <img src={profile.avatarUrl} alt={`${profile.displayName}'s profile`} className="h-20 w-20 rounded-full border border-border object-cover" referrerPolicy="no-referrer" />
          ) : null}
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold tracking-tight">{profile.displayName}</h1>
            {profile.headline && <p className="mt-1 text-lg text-muted-foreground">{profile.headline}</p>}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              {profile.specialization && <span>{profile.specialization}</span>}
              {profile.experienceLevel && <span>{profile.experienceLevel}</span>}
              {profile.professionalStatus && <span>{profile.professionalStatus}</span>}
              {profile.location && <span>{profile.location}</span>}
            </div>
            {profile.bio && <p className="mt-5 whitespace-pre-wrap">{profile.bio}</p>}
            {profile.contactEmail && (
              <p className="mt-5 text-sm">
                Professional contact: <a className="text-primary underline underline-offset-4" href={`mailto:${profile.contactEmail}`}>{profile.contactEmail}</a>
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {profile.skills?.length ? (
        <Card>
          <CardHeader><CardTitle><h2 className="flex items-center gap-2"><Wrench className="h-5 w-5" aria-hidden="true" />Skills</h2></CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {profile.skills.map((skill, index) => (
              <div key={`${skill.name}-${index}`} className="rounded-md border border-border p-4">
                <h3 className="font-medium">{skill.name}</h3>
                {skill.category && <p className="text-sm text-muted-foreground">{skill.category}</p>}
                {skill.description && <p className="mt-2 text-sm">{skill.description}</p>}
                <ClaimLabel claimStatus={skill.claimStatus} />
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {profile.experience?.length ? (
        <Card>
          <CardHeader><CardTitle><h2 className="flex items-center gap-2"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" />Experience</h2></CardTitle></CardHeader>
          <CardContent className="space-y-5">
            {profile.experience.map((entry, index) => (
              <article key={`${entry.title}-${index}`} className="border-l-2 border-border pl-4">
                <h3 className="font-semibold">{entry.title}</h3>
                <p className="text-sm text-muted-foreground">{entry.organization}{entry.employmentType ? ` · ${entry.employmentType}` : ""}</p>
                <p className="text-sm text-muted-foreground">{formatPeriod(entry.startDate, entry.endDate, entry.isCurrent)}{entry.location ? ` · ${entry.location}` : ""}</p>
                {entry.description && <p className="mt-2 whitespace-pre-wrap text-sm">{entry.description}</p>}
                <ClaimLabel claimStatus={entry.claimStatus} />
              </article>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {profile.education?.length ? (
        <Card>
          <CardHeader><CardTitle><h2 className="flex items-center gap-2"><GraduationCap className="h-5 w-5" aria-hidden="true" />Education</h2></CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {profile.education.map((entry, index) => (
              <article key={`${entry.institution}-${index}`}>
                <h3 className="font-semibold">{entry.qualification}</h3>
                <p className="text-sm text-muted-foreground">{entry.institution}{entry.fieldOfStudy ? ` · ${entry.fieldOfStudy}` : ""}</p>
                <p className="text-sm text-muted-foreground">{formatPeriod(entry.startDate, entry.endDate)}</p>
                <ClaimLabel claimStatus={entry.claimStatus} />
              </article>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {profile.certifications?.length ? (
        <Card>
          <CardHeader><CardTitle><h2 className="flex items-center gap-2"><ShieldCheck className="h-5 w-5" aria-hidden="true" />Certifications</h2></CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {profile.certifications.map((entry, index) => (
              <article key={`${entry.name}-${index}`}>
                <h3 className="font-semibold">{entry.name}</h3>
                <p className="text-sm text-muted-foreground">{entry.issuer}</p>
                {(entry.issueDate || entry.expiryDate) && <p className="text-sm text-muted-foreground">{formatPeriod(entry.issueDate, entry.expiryDate)}</p>}
                <ClaimLabel claimStatus={entry.claimStatus} />
              </article>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {profile.projects?.length ? (
        <Card>
          <CardHeader><CardTitle><h2>Projects and contributions</h2></CardTitle></CardHeader>
          <CardContent className="space-y-5">
            {profile.projects.map((project, index) => (
              <article key={`${project.name}-${index}`}>
                <h3 className="font-semibold">{project.name}</h3>
                {project.role && <p className="text-sm text-muted-foreground">{project.role}</p>}
                <p className="mt-2 whitespace-pre-wrap text-sm">{project.description}</p>
                {project.technologies.length > 0 && <p className="mt-2 text-sm text-muted-foreground">Technologies: {project.technologies.join(", ")}</p>}
                {project.projectUrl && <a className="mt-2 inline-block text-sm text-primary underline underline-offset-4" href={project.projectUrl} target="_blank" rel="noopener noreferrer">Open project link</a>}
                <p className="mt-2"><ClaimLabel claimStatus={project.claimStatus} /></p>
              </article>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <p className="text-sm text-muted-foreground">
        Profile information is provided by its owner. Evidence references, credential identifiers, and credential URLs are not displayed. CyberConnect does not independently verify the claims shown here.
      </p>
    </main>
  );
}
