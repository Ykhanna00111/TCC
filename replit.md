# TheCyberConnect Platform

## Overview
TheCyberConnect is a comprehensive Unified Cybersecurity Platform designed to empower professionals to create, share, and discover cutting-edge security content. It aims to be an innovative digital learning ecosystem, providing resources such as jobs, courses, content, and events. The platform is a product of Meta Infinium, an AI & Cybersecurity-driven tech company, ensuring brand alignment, SEO optimization, and legal compliance while maintaining its distinct product identity.

## User Preferences
- User prefers clear, non-technical explanations.
- Focus on practical solutions over technical details.
- Document solutions for easy reference in future remixes.

## System Architecture
The platform utilizes a modern web stack:
-   **Frontend**: React.js with TypeScript using Vite, styled with Tailwind CSS and Radix UI components.
-   **Backend**: Express.js server managing sessions and API routes.
-   **Database**: PostgreSQL with Drizzle ORM and the `pg` driver. Neon is the intended development provider; production configuration is supplied independently by the hosting environment.
-   **Authentication**: Local email/password authentication with bcrypt, PostgreSQL-backed sessions, database-refreshed roles, and OTP email verification. Registration requires a separate login.
-   **Security**:
    -   Password hashes are stripped from all API responses using object destructuring.
    -   Production requires an externally configured `SESSION_SECRET` (at least 32 bytes) and PostgreSQL.
    -   Sessions use the singular `session` table expected by `connect-pg-simple`; expired rows are pruned.
    -   Cookie-authenticated API mutations require a same-origin `Origin` or `Referer`.
    -   OTP state and hashed rate-limit keys are stored in PostgreSQL; passwords are bcrypt-hashed before persistence.
    -   Role-aware login redirects (admin → /dashboard/admin, creator → /dashboard/creator, user → /dashboard/user).
    -   **Privilege escalation prevention**: Registration role is server-side enforced to only 'user' or 'creator'. Any other role (including 'admin') is normalized to 'user'. Schema validation also enforces this via z.enum.
    -   Initial administrator provisioning is explicit, guarded, and never overwrites an existing administrator.
    -   Database connections require `DATABASE_TARGET` and an exact `DATABASE_EXPECTED_HOST` match; keep development and production credentials separate.
    -   **Integer overflow protection**: All resource ID parameters are validated against PostgreSQL integer max (2,147,483,647) and must be positive integers. Returns 400 for invalid IDs.
    -   **Input sanitization**: Null bytes in search queries are rejected with 400. All name fields have max length limits (50 chars for names, 255 for emails).
    -   **Graceful logout**: Logout endpoint handles missing sessions without crashing.
    -   **Comprehensive parseInt validation**: All 12+ user tracking routes (jobId, courseId, eventId, sessionId) use `parseIdParam()` with NaN and range validation.
-   **UI/UX Decisions**:
    -   Branding aligned with Meta Infinium, featuring "Powered by Meta Infinium" in the header and "A Meta Infinium Product" in the footer.
    -   Responsive design implemented across all pages, including a mobile-friendly header with a hamburger menu, responsive logo sizing (40px mobile, 48-52px desktop), and optimized layouts for dashboard and login pages.
    -   Integration of a comprehensive News & Announcements system with CRUD operations and targeting capabilities.
    -   Dedicated detail pages for Jobs (/jobs/:id), Courses (/courses/:id), Events (/events/:id), and Content (/content/:id) replacing previous alert() dialogs.
    -   Dedicated About page clearly distinguishing between TheCyberConnect's mission and Meta Infinium's parent company overview.
    -   Legal pages (Privacy Policy, Terms of Service) are Meta Infinium branded and reference Meta Infinium as the operating company.
    -   SEO strategy includes extensive meta tags (title, description, keywords, author, publisher) and Schema.org JSON-LD markup to enhance search engine visibility and brand association.

## Recent Changes
- **Feb 2026**: Feature enhancements round:
  - Added externalLink fields to jobs, courses, content, and news tables
  - Added likes counter to news table
  - Admin can now delete any content (jobs, courses, content, events) - not just their own
  - Full admin CRUD for News management (create, edit, delete) via admin dashboard
  - News likes endpoint (POST /api/news/:id/like)
  - Fixed detail page data fetching bug (queryKey format was fetching list instead of single item)
  - Added Apply/Enroll/View External Link buttons on detail pages
  - Rebranded from "Cybersecurity Community Platform" to "Unified Cybersecurity Platform"
  - Added content analytics (views, likes, enrollments, participants) to creator dashboard
- **Feb 2026**: Migrated database from Neon to Supabase PostgreSQL
- **Feb 2026**: Security audit fixes - password hash exposure, OTP logging, rate limiting, session secret hardening
- **Feb 2026**: Created detail pages for jobs, courses, events (replacing alert() dialogs)
- **Feb 2026**: Fixed all TypeScript errors in storage.ts, routes.ts, and otp.ts (36+ errors resolved)
- **Feb 2026**: Implemented role-aware login redirects
- **Feb 2026**: Comprehensive QA testing - fixed NaN validation bug on all detail/delete/admin endpoints (20 endpoints now return 400 for invalid IDs instead of 500)
- **Feb 2026**: Security hardening round 2:
  - Fixed privilege escalation vulnerability (role enforcement in registration)
  - Fixed integer overflow on all resource endpoints (PostgreSQL int max validation)
  - Fixed null byte injection in search queries
  - Fixed logout crash for unauthenticated requests
  - Added input length limits on registration and profile update fields
  - Validated all 12+ parseInt calls in user tracking routes
  - Improved 404 page for unauthenticated users (shows proper NotFound instead of login form)
  - Made About page publicly accessible without authentication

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
