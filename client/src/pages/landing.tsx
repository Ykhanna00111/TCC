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
      
      {/* Platform Overview */}
      <section id="platform-overview" className="py-16 cyber-secondary">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold cyber-text mb-4">How TheCyberConnect Works</h2>
            <p className="text-xl cyber-muted max-w-3xl mx-auto">
              Choose your path in the cybersecurity community. Join as a User to explore opportunities, or become a Creator to share knowledge and opportunities.
            </p>
          </div>
          
          <div className="grid md:grid-cols-2 gap-8">
            <div className="cyber-border border-2 rounded-lg p-8 hover:border-green-400 transition-colors">
              <div className="text-center">
                <div className="w-16 h-16 bg-blue-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-2xl">👤</span>
                </div>
                <h3 className="text-xl font-bold cyber-text mb-4">Join as User</h3>
                <ul className="text-left space-y-2 cyber-muted">
                  <li>• Browse cybersecurity job opportunities</li>
                  <li>• Access free and premium courses</li>
                  <li>• Read educational content and tutorials</li>
                  <li>• Participate in CTFs and events</li>
                  <li>• Stay updated with latest security news</li>
                </ul>
              </div>
            </div>
            
            <div className="cyber-border border-2 rounded-lg p-8 hover:border-green-400 transition-colors">
              <div className="text-center">
                <div className="w-16 h-16 bg-green-400/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-2xl">✨</span>
                </div>
                <h3 className="text-xl font-bold cyber-text mb-4">Become a Creator</h3>
                <ul className="text-left space-y-2 cyber-muted">
                  <li>• Post job openings for your company</li>
                  <li>• Create and sell cybersecurity courses</li>
                  <li>• Publish educational content</li>
                  <li>• Organize events and competitions</li>
                  <li>• Share breaking security news</li>
                </ul>
              </div>
            </div>
          </div>
          
          <div className="text-center mt-12">
            <button
              onClick={() => window.location.href = '/login'}
              className="cyber-green-bg text-black px-8 py-3 rounded-lg font-semibold hover:bg-opacity-80 transition-all duration-200"
            >
              Get Started Today
            </button>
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
