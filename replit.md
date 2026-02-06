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
-   **Database**: Supabase PostgreSQL with Drizzle ORM for type-safe database interactions. Migrated from Neon to Supabase using the `pg` driver with standard PostgreSQL Pool.
-   **Authentication**: Local authentication system with bcrypt for password hashing and session management. It includes role-based access control (user, creator, admin) and auto-login after registration. OTP-based email verification for registration.
-   **Security**:
    -   Password hashes are stripped from all API responses using object destructuring.
    -   Session secret uses `crypto.randomBytes()` fallback if `SESSION_SECRET` env var is not set.
    -   OTP codes are never logged to console.
    -   OTP endpoints are rate-limited (3 requests per email per 10 minutes) using in-memory tracking.
    -   Role-aware login redirects (admin → /dashboard/admin, creator → /dashboard/creator, user → /dashboard/user).
-   **UI/UX Decisions**:
    -   Branding aligned with Meta Infinium, featuring "Powered by Meta Infinium" in the header and "A Meta Infinium Product" in the footer.
    -   Responsive design implemented across all pages, including a mobile-friendly header with a hamburger menu, responsive logo sizing (40px mobile, 48-52px desktop), and optimized layouts for dashboard and login pages.
    -   Integration of a comprehensive News & Announcements system with CRUD operations and targeting capabilities.
    -   Dedicated detail pages for Jobs (/jobs/:id), Courses (/courses/:id), Events (/events/:id), and Content (/content/:id) replacing previous alert() dialogs.
    -   Dedicated About page clearly distinguishing between TheCyberConnect's mission and Meta Infinium's parent company overview.
    -   Legal pages (Privacy Policy, Terms of Service) are Meta Infinium branded and reference Meta Infinium as the operating company.
    -   SEO strategy includes extensive meta tags (title, description, keywords, author, publisher) and Schema.org JSON-LD markup to enhance search engine visibility and brand association.

## Recent Changes
- **Feb 2026**: Migrated database from Neon to Supabase PostgreSQL
- **Feb 2026**: Security audit fixes - password hash exposure, OTP logging, rate limiting, session secret hardening
- **Feb 2026**: Created detail pages for jobs, courses, events (replacing alert() dialogs)
- **Feb 2026**: Fixed all TypeScript errors in storage.ts, routes.ts, and otp.ts (36+ errors resolved)
- **Feb 2026**: Implemented role-aware login redirects
- **Feb 2026**: Comprehensive QA testing - fixed NaN validation bug on all detail/delete/admin endpoints (20 endpoints now return 400 for invalid IDs instead of 500)

## External Dependencies
-   **Supabase PostgreSQL**: Primary database for all application data (migrated from Neon).
-   **pg**: PostgreSQL driver for database connections.
-   **bcrypt**: For secure password hashing.
-   **Express Sessions**: For managing user sessions on the backend.
-   **SendGrid / Resend**: For email OTP verification (integrations installed).
-   **Meta Infinium Website**: www.metainfinium.com (linked for branding and SEO).
-   **Social Media**: LinkedIn, Instagram (for Meta Infinium branding).

## Key File Locations
- **Schema**: `shared/schema.ts` - Database schema and types
- **Storage**: `server/storage.ts` - Data access layer (MemStorage + DatabaseStorage)
- **Routes**: `server/routes.ts` - API endpoints
- **Auth/OTP**: `server/otp.ts`, `server/email.ts` - OTP verification and email
- **Database**: `server/db.ts` - PostgreSQL connection setup
- **Pages**: `client/src/pages/` - All frontend pages
- **Components**: `client/src/components/` - Shared UI components
