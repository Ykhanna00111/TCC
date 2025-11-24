# TheCyberConnect Platform

## Overview
TheCyberConnect is a comprehensive cybersecurity knowledge platform designed to empower professionals to create, share, and discover cutting-edge security content. It aims to be an innovative digital learning ecosystem, providing resources such as jobs, courses, content, and events. The platform is a product of Meta Infinium, an AI & Cybersecurity-driven tech company, ensuring brand alignment, SEO optimization, and legal compliance while maintaining its distinct product identity.

## User Preferences
- User prefers clear, non-technical explanations.
- Focus on practical solutions over technical details.
- Document solutions for easy reference in future remixes.

## System Architecture
The platform utilizes a modern web stack:
-   **Frontend**: React.js with TypeScript using Vite, styled with Tailwind CSS and Radix UI components.
-   **Backend**: Express.js server managing sessions and API routes.
-   **Database**: PostgreSQL with Drizzle ORM for type-safe database interactions.
-   **Authentication**: Local authentication system with bcrypt for password hashing and session management. It includes role-based access control (user, creator, admin) and auto-login after registration.
-   **UI/UX Decisions**:
    -   Branding aligned with Meta Infinium, featuring "Powered by Meta Infinium" in the header and "A Meta Infinium Product" in the footer.
    -   Responsive design implemented across all pages, including a mobile-friendly header with a hamburger menu, responsive logo sizing (40px mobile, 48-52px desktop), and optimized layouts for dashboard and login pages.
    -   Integration of a comprehensive News & Announcements system with CRUD operations and targeting capabilities.
    -   Dedicated About page clearly distinguishing between TheCyberConnect's mission and Meta Infinium's parent company overview.
    -   Legal pages (Privacy Policy, Terms of Service) are Meta Infinium branded and reference Meta Infinium as the operating company.
    -   SEO strategy includes extensive meta tags (title, description, keywords, author, publisher) and Schema.org JSON-LD markup to enhance search engine visibility and brand association.

## External Dependencies
-   **PostgreSQL**: Primary database for all application data.
-   **bcrypt**: For secure password hashing.
-   **Express Sessions**: For managing user sessions on the backend.
-   **SendGrid (Deferred)**: Proposed for email OTP verification, but its integration is pending.
-   **Meta Infinium Website**: www.metainfinium.com (linked for branding and SEO).
-   **Social Media**: LinkedIn, Instagram (for Meta Infinium branding).