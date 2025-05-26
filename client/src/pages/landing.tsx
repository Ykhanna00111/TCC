import Navigation from "@/components/navigation";
import Hero from "@/components/hero";
import JobsSection from "@/components/jobs-section";
import CoursesSection from "@/components/courses-section";
import ContentSection from "@/components/content-section";
import EventsSection from "@/components/events-section";
import NewsSection from "@/components/news-section";
import Footer from "@/components/footer";

export default function Landing() {
  return (
    <div className="min-h-screen cyber-dark cyber-text">
      <Navigation />
      <Hero />
      
      {/* Platform Statistics */}
      <section className="py-16 cyber-secondary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
            <div className="text-center">
              <div className="text-3xl font-bold cyber-green mb-2">15,000+</div>
              <div className="cyber-muted">Active Jobs</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold cyber-green mb-2">500+</div>
              <div className="cyber-muted">Courses</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold cyber-green mb-2">200+</div>
              <div className="cyber-muted">Events Monthly</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold cyber-green mb-2">50K+</div>
              <div className="cyber-muted">Community Members</div>
            </div>
          </div>
        </div>
      </section>

      <JobsSection />
      <CoursesSection />
      <ContentSection />
      <EventsSection />
      <NewsSection />
      <Footer />
    </div>
  );
}
