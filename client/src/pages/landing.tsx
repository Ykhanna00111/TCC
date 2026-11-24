import {
  BookOpen,
  Building2,
  CalendarDays,
  GraduationCap,
  Handshake,
  Microscope,
  Network,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { Link } from "wouter";
import Hero from "@/components/hero";
import OpportunityPreview from "@/components/opportunity-preview";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const stakeholders = [
  { title: "Cybersecurity professionals", Icon: ShieldCheck },
  { title: "Students and emerging talent", Icon: GraduationCap },
  { title: "Employers and security companies", Icon: Building2 },
  { title: "Independent communities", Icon: UsersRound },
  { title: "Universities and institutions", Icon: Network },
  { title: "Researchers and academics", Icon: Microscope },
];

const pillars = [
  {
    title: "Professional Network",
    description:
      "A home for people building careers in cybersecurity. Accounts and personal workspaces are available; member discovery and professional connections are planned.",
    status: "Account tools available",
    href: "/register",
    link: "Create an account",
    Icon: Network,
  },
  {
    title: "Opportunities and Talent",
    description:
      "Explore publicly listed cybersecurity roles. Applications, employer workspaces, and candidate discovery are not currently available.",
    status: "Opportunity listings available",
    href: "/jobs",
    link: "Browse opportunities",
    Icon: Handshake,
  },
  {
    title: "Organization Network",
    description:
      "A future space for cybersecurity companies, universities, and institutions. Organization profiles and membership tools are not live yet.",
    status: "Planned",
    Icon: Building2,
  },
  {
    title: "Community and Events",
    description:
      "Find listed cybersecurity events and activities. Independent community directories and membership features are planned.",
    status: "Event listings available",
    href: "/events",
    link: "Explore events",
    Icon: CalendarDays,
  },
  {
    title: "Knowledge and Research Network",
    description:
      "Read published articles, writeups, and research content. Research collaboration and academic profiles are planned.",
    status: "Published content available",
    href: "/content",
    link: "Discover knowledge",
    Icon: BookOpen,
  },
  {
    title: "Trust and Intelligence Layer",
    description:
      "A trust-first direction built around evidence and accountability. Identity or organization verification, reputation scores, and trust claims are not available.",
    status: "Planned; no verification claims",
    href: "/trust-and-safety",
    link: "Our trust approach",
    Icon: ShieldCheck,
  },
];

export default function Landing() {
  return (
    <main className="bg-background text-foreground">
      <Hero />

      <section id="ecosystem" className="border-b border-border bg-muted/40 py-section">
        <div className="mx-auto max-w-wide px-gutter">
          <div className="max-w-3xl">
            <p className="mb-3 text-sm font-semibold text-primary">One connected ecosystem</p>
            <h2 className="text-page-title">Built around the people who make cybersecurity work</h2>
            <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
              CyberConnect brings pathways to opportunity, learning, events, and published knowledge
              into one place—while the people and groups behind the industry retain their own voice
              and identity.
            </p>
          </div>
          <ul className="mt-9 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stakeholders.map(({ title, Icon }) => (
              <li key={title} className="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-medium">{title}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="platform-overview" className="py-section">
        <div className="mx-auto max-w-wide px-gutter">
          <div className="mb-9 max-w-3xl">
            <p className="mb-3 text-sm font-semibold text-primary">The platform</p>
            <h2 className="text-page-title">Six connected pillars, built with clear boundaries</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Explore what is available today and what remains planned. We do not present future
              network, organization, or trust capabilities as active services.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pillars.map(({ title, description, status, href, link, Icon }) => (
              <Card key={title} className="flex h-full flex-col">
                <CardHeader>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="rounded-full border border-border px-3 py-1 text-xs font-medium text-muted-foreground">
                      {status}
                    </span>
                  </div>
                  <CardTitle>{title}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col">
                  <p className="leading-relaxed text-muted-foreground">{description}</p>
                  {href && link ? (
                    <Button className="mt-5 w-fit" variant="link" asChild>
                      <Link href={href}>{link}</Link>
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <OpportunityPreview />

      <section className="border-y border-border bg-muted/40 py-section">
        <div className="mx-auto grid max-w-wide gap-8 px-gutter lg:grid-cols-2 lg:items-center">
          <div>
            <p className="mb-3 text-sm font-semibold text-primary">Organizations and communities</p>
            <h2 className="text-page-title">Make room for independent identity</h2>
          </div>
          <div className="space-y-4 leading-relaxed text-muted-foreground">
            <p>
              Cybersecurity companies, universities, institutions, and independent communities are
              part of the vision. CyberConnect does not claim partnerships or endorsements, and it
              does not yet provide organization profiles, community directories, or membership
              management.
            </p>
            <p>
              Interested in future participation? Contact Meta Infinium to discuss the direction;
              this is an inquiry, not a promise of onboarding or a partnership.
            </p>
            <Button variant="outline" asChild>
              <Link href="/contact">Ask about participation</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="py-section">
        <div className="mx-auto grid max-w-wide gap-8 px-gutter lg:grid-cols-[1fr_auto] lg:items-center">
          <div className="max-w-3xl">
            <p className="mb-3 text-sm font-semibold text-primary">Knowledge and research</p>
            <h2 className="text-page-title">Share work that moves the field forward</h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Publicly published content can be explored without signing in. The existing content
              workflow supports articles, writeups, and research-paper listings; research
              collaboration spaces and institutional research profiles are future capabilities.
            </p>
          </div>
          <Button size="lg" variant="outline" asChild>
            <Link href="/content">Explore published knowledge</Link>
          </Button>
        </div>
      </section>

      <section className="border-y border-border bg-muted/40 py-section">
        <div className="mx-auto grid max-w-wide gap-8 px-gutter lg:grid-cols-[1fr_1fr]">
          <div>
            <p className="mb-3 text-sm font-semibold text-primary">Trust, privacy, accountability</p>
            <h2 className="text-page-title">Trust should be earned, explained, and privacy-aware</h2>
          </div>
          <div>
            <ul className="space-y-3 leading-relaxed text-muted-foreground">
              <li>Professional profile claims are self-reported; an evidence reference is marked submitted, not reviewed. CyberConnect does not currently verify identities or organizations.</li>
              <li>Review states apply to supported published listings; they are not independent certifications or endorsements.</li>
              <li>Members may opt into public professional discovery and choose visible profile sections; this is not an employer-specific candidate-sharing workflow.</li>
              <li>Evidence review, reporting, appeals, and reputation tools require future policy and operational work.</li>
            </ul>
            <Button className="mt-5" variant="outline" asChild>
              <Link href="/trust-and-safety">Read Trust &amp; Safety</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="py-section">
        <div className="mx-auto max-w-wide px-gutter">
          <div className="surface-panel flex flex-col gap-7 p-6 sm:p-9 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="mb-3 text-sm font-semibold text-primary">Take part</p>
              <h2 className="text-page-title">Start with the capabilities available today</h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Professionals and emerging talent can create an account. Employers, organizations,
                communities, and researchers can get in touch about the evolving roadmap.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
              <Button size="lg" asChild>
                <Link href="/register">Join CyberConnect</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/contact">Contact us</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
