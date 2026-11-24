import type { ReactNode } from "react";
import Footer from "@/components/footer";
import Navigation from "@/components/navigation";
import { ApplicationShellContext } from "@/components/layout-context";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <ApplicationShellContext.Provider value="public">
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Navigation />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
        <div id="main-content" className="flex-1" tabIndex={-1}>{children}</div>
        <Footer inLayout />
      </div>
    </ApplicationShellContext.Provider>
  );
}
