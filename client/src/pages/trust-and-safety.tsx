import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowRight, Building2, Eye, FileCheck2, Flag, ShieldCheck } from "lucide-react";

const principles = [
  {
    title: "Evidence before claims",
    description:
      "Professional profile claims remain self-reported, and profile evidence references are not reviewed. Authorized organization members can submit registration evidence for separate platform review; submission alone is not verification. CyberConnect does not verify member identities or issue independent certifications or trust scores.",
    Icon: FileCheck2,
  },
  {
    title: "Clear review boundaries",
    description:
      "Some submitted listings and content pass through existing moderation before publication. Evidence references on profiles are not reviewed. A publication state is not an endorsement of a person, employer, product, or claim.",
    Icon: ShieldCheck,
  },
  {
    title: "Privacy by restraint",
    description:
      "Members may opt in to public professional discovery and choose visible sections. For each job application, candidates separately select profile sections to share with that organization. Account email and unselected sections are excluded; the employer does not receive general profile access.",
    Icon: Eye,
  },
  {
    title: "Opportunity evidence is distinct",
    description:
      "Organizations created in the employer workspace are unverified by default. Organization evidence status changes only through the separate platform review workflow. Published listings pass through the existing publication moderation gate, but publication does not independently verify the employer or guarantee a vacancy.",
    Icon: Building2,
  },
  {
    title: "Accountability is still developing",
    description:
      "Dedicated reporting, appeals, evidence review, and trust operations are not yet available as product workflows. We will not represent them as operational until they are.",
    Icon: Flag,
  },
];

export default function TrustAndSafety() {
  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Trust &amp; Safety</p>
        <h1 className="text-page-title">Trust is a practice, not a badge</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          CyberConnect is being built with evidence-backed claims, transparent states, user privacy,
          and accountability in mind. The current product does not yet provide every capability
          needed to make those principles an operational trust system.
        </p>
      </header>

      <div className="mt-9 grid gap-4 md:grid-cols-2">
        {principles.map(({ title, description, Icon }) => (
          <Card key={title}>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <CardTitle>{title}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="leading-relaxed text-muted-foreground">{description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <section className="mt-9 rounded-lg border border-border bg-muted/40 p-6 sm:p-8">
        <h2 className="text-section-title">Need to contact the team?</h2>
        <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
          Contact Meta Infinium about a platform concern or question. This page does not create a
          formal reporting or appeals case; those workflows are future work.
        </p>
        <Button className="mt-5" asChild>
          <Link href="/contact">Contact CyberConnect <ArrowRight aria-hidden="true" /></Link>
        </Button>
      </section>
    </main>
  );
}
