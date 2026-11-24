import { ArrowRight, BookOpen, BriefcaseBusiness, CalendarDays, FileText } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";

const platformLinks = [
  { href: "/jobs", label: "Opportunities", detail: "Explore public cybersecurity roles", Icon: BriefcaseBusiness },
  { href: "/courses", label: "Courses", detail: "Browse cybersecurity learning", Icon: BookOpen },
  { href: "/content", label: "Knowledge", detail: "Read published contributions", Icon: FileText },
  { href: "/events", label: "Events", detail: "Discover listed events", Icon: CalendarDays },
];

export default function Hero() {
  return (
    <section className="border-b border-border bg-background">
      <div className="mx-auto grid max-w-wide items-center gap-12 px-gutter py-section lg:grid-cols-[1.15fr_0.85fr] lg:gap-16">
        <div>
          <p className="mb-5 text-sm font-semibold tracking-wide text-primary">
            Cybersecurity, connected
          </p>
          <h1 className="text-display max-w-3xl text-foreground">
            The trusted operating network for the cybersecurity industry
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            CyberConnect brings professionals, emerging talent, employers, institutions, researchers, and independent communities closer to the opportunities and knowledge they need.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" asChild>
              <Link href="/register">Join CyberConnect</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <a href="#platform-overview">Explore the platform <ArrowRight aria-hidden="true" /></a>
            </Button>
          </div>
        </div>

        <nav className="surface-panel p-5 sm:p-7" aria-label="Explore CyberConnect">
          <h2 className="text-section-title mb-1">Explore the ecosystem</h2>
          <p className="mb-5 text-sm text-muted-foreground">
            Browse public opportunities, events, courses, and published knowledge.
          </p>
          <ul className="divide-y divide-border">
            {platformLinks.map(({ href, label, detail, Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex items-center gap-4 rounded-md py-4 focus-visible:outline-offset-4"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground group-hover:text-primary">{label}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">{detail}</span>
                  </span>
                  <span className="text-muted-foreground transition-transform group-hover:translate-x-1" aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
