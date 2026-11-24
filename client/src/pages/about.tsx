import { Link } from "wouter";
import { ArrowRight, BookOpen, BriefcaseBusiness, CalendarDays, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const currentCapabilities = [
  {
    title: "Opportunity listings",
    description: "Browse public cybersecurity roles and review listing details.",
    href: "/jobs",
    Icon: BriefcaseBusiness,
  },
  {
    title: "Courses and learning",
    description: "Explore the existing course catalogue and its available details.",
    href: "/courses",
    Icon: BookOpen,
  },
  {
    title: "Published knowledge",
    description: "Read approved articles, writeups, and research-paper listings.",
    href: "/content",
    Icon: Shield,
  },
  {
    title: "Events",
    description: "Discover public listings for cybersecurity events and activities.",
    href: "/events",
    Icon: CalendarDays,
  },
];

export default function About() {
  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">About CyberConnect</p>
        <h1 className="text-page-title">A trusted operating network for the cybersecurity industry</h1>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">
          CyberConnect is an India-first, globally accessible cybersecurity ecosystem in development.
          Its direction is to connect professionals, emerging talent, employers, organizations,
          independent communities, and researchers through useful, transparent public and member
          experiences.
        </p>
      </header>

      <section className="mt-10">
        <h2 className="text-section-title">What is available today</h2>
        <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
          The current product provides public discovery for selected listings and knowledge, along
          with existing account and publishing workflows. Professional connections, organization
          spaces, community membership, research collaboration, candidate discovery, and
          verification operations remain planned—not active services.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {currentCapabilities.map(({ title, description, href, Icon }) => (
            <Card key={title}>
              <CardHeader>
                <Icon className="mb-2 h-5 w-5 text-primary" aria-hidden="true" />
                <CardTitle>{title}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
                <Button className="mt-4 px-0" variant="link" asChild>
                  <Link href={href}>Explore <ArrowRight aria-hidden="true" /></Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-12 rounded-lg border border-border bg-muted/40 p-6 sm:p-8">
        <p className="text-sm font-semibold text-primary">Meta Infinium</p>
        <h2 className="mt-2 text-section-title">Built as a Meta Infinium product</h2>
        <p className="mt-3 max-w-3xl leading-relaxed text-muted-foreground">
          CyberConnect is operated as a Meta Infinium product. The platform is being developed
          incrementally; no partner, employer, university, community, or independent certification
          is implied by this relationship.
        </p>
        <Button className="mt-5" variant="outline" asChild>
          <a href="https://www.metainfinium.com" target="_blank" rel="noopener noreferrer">
            Visit Meta Infinium <ArrowRight aria-hidden="true" />
          </a>
        </Button>
      </section>
    </main>
  );
}
