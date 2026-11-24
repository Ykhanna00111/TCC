import { Link } from "wouter";
import { ArrowUpRight, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const contactEmail = "metainfinium@gmail.com";

export default function Contact() {
  return (
    <main className="mx-auto max-w-wide px-gutter py-section">
      <header className="max-w-3xl">
        <p className="mb-3 text-sm font-semibold text-primary">Contact</p>
        <h1 className="text-page-title">Get in touch with CyberConnect</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
          CyberConnect is a Meta Infinium product. For general questions or to discuss future
          participation by an employer, institution, researcher, or independent community, contact
          the team directly.
        </p>
      </header>

      <Card className="mt-8 max-w-2xl">
        <CardContent className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-semibold">Email Meta Infinium</h2>
              <a className="mt-1 inline-block text-sm text-primary underline-offset-4 hover:underline" href={`mailto:${contactEmail}`}>
                {contactEmail}
              </a>
            </div>
          </div>
          <Button variant="outline" asChild>
            <a href={`mailto:${contactEmail}?subject=CyberConnect%20enquiry`}>
              Send an email <ArrowUpRight aria-hidden="true" />
            </a>
          </Button>
        </CardContent>
      </Card>

      <p className="mt-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        Organization profiles, community onboarding, and dedicated reporting workflows are not yet
        available. Contacting us does not imply a partnership or guarantee a response time.
      </p>

      <Button className="mt-6" variant="link" asChild>
        <Link href="/trust-and-safety">Read the Trust &amp; Safety information</Link>
      </Button>
    </main>
  );
}
