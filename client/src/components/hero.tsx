import { Button } from "@/components/ui/button";
import logoPath from "@assets/ChatGPT_Image_Nov_23__2025__05_30_36_AM-removebg-preview_1763856619538.png";

export default function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/90 to-transparent z-10"></div>
      <div 
        className="relative min-h-[600px] bg-cover bg-center"
        style={{
          backgroundImage: "url('https://images.unsplash.com/photo-1550751827-4bd374c3f58b?ixlib=rb-4.0.3&auto=format&fit=crop&w=1920&h=600')"
        }}
      >
        <div className="relative z-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-32">
          <div className="max-w-3xl">
            <div className="flex flex-col items-start gap-4 mb-6">
              <img 
                src={logoPath} 
                alt="TheCyberConnect Logo" 
                className="w-20 h-20 md:w-24 md:h-24 object-contain"
              />
              <h1 className="text-5xl md:text-6xl font-bold">
                Welcome to <span className="matrix-glow cyber-green">TheCyberConnect</span>
              </h1>
            </div>
            <p className="text-xl cyber-muted mb-8 leading-relaxed">
              Jobs, courses, content, events, and news - everything you need to advance your cybersecurity career in one comprehensive platform.
            </p>
            <div className="flex flex-col sm:flex-row gap-4">
              <Button 
                onClick={() => window.location.href = '/login'}
                className="cyber-green-bg text-black px-8 py-4 rounded-lg font-semibold text-lg hover:bg-opacity-80 transition-all duration-200 pulse-green"
              >
                Get Started
              </Button>
              <Button 
                onClick={() => {
                  const element = document.getElementById('platform-overview');
                  element?.scrollIntoView({ behavior: 'smooth' });
                }}
                variant="outline"
                className="border-green-400 text-green-400 px-8 py-4 rounded-lg font-semibold text-lg hover:bg-green-400 hover:text-black transition-all duration-200"
              >
                Explore Platform
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
