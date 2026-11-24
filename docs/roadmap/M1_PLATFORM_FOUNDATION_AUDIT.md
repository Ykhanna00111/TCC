# CyberConnect M1 Platform Foundation Audit and Blueprint

**Audit date:** 2026-11-24
**Scope:** Read-only source audit and implementation planning. No application or database source was changed; no database was queried or written.
**Product direction:** “CyberConnect — The trusted operating network for the cybersecurity industry.”

## 1. Executive assessment

### Verdict: M1 is not ready to be treated as a completed platform foundation

The repository contains useful working slices—email/password authentication with OTP registration, jobs, courses, articles/content, events, saved jobs, enrolments, announcements, and administrator moderation—but these are an early content portal, not yet a professional/organization network. The existing React, TypeScript, Vite, Express, PostgreSQL, and Drizzle stack is a reasonable foundation. Keep it as a modular monolith; do not rewrite it or introduce new infrastructure.

The highest-priority findings are foundational rather than cosmetic:

1. **The public and authenticated route models are inconsistent.** The app's route gate renders the sign-in form for every non-public path when signed out; only About, Privacy, and Terms are public. The public homepage components are not mounted. Successful login returns `/dashboard/user`, `/dashboard/creator`, or `/dashboard/admin`, none of which is a declared route. This can strand users on the not-found page after authentication.
2. **There are two competing application implementations.** The package scripts start the TypeScript Express app, while root Python entry points expose a second FastAPI/Jinja app containing in-memory sample records and simplified demo authentication. Determine and document the intended production entry point before future deploy or feature work; do not silently delete either implementation.
3. **Most of the six-pillar product is absent.** There is no professional discovery or connections graph, job application workflow, organization/team model, community/membership model, research identity, or identity/organization evidence review. Existing authoring and event features are useful but partial.
4. **The front-end is not a coherent public product yet.** Page-level headers and visual conventions are duplicated, the dark/neon theme is hard-coded into most screens, and no distinct public, professional, employer, community, or trust workspaces exist. Existing Radix/shadcn-style primitives are worth reusing.
5. **Current trust claims must be conservative.** Some unmounted landing/demo material contains fixed statistics and sample activity; the user profile also defines achievements as fixed copy. Do not publish those as live platform evidence. A "verified" state must not be shown until evidence, review, and appeal policies exist.

M1 should establish truthful public entry, predictable routes, shared shells, a reusable accessible visual system, typed API/error conventions, permission seams, and reliable tests. M1 should not attempt to implement the entire network, hire marketplace, research ecosystem, trust program, billing, AI matching, or broad analytics.

### Audit limits and baseline

- This is a source review, not a live-service, database, deployment, or assistive-technology test. No environment secrets were read. No `DATABASE_URL` was used.
- The source checks run for this audit were `npm test` (8 passing tests) and `npx tsc --noEmit --incremental false` (passed). No build was run because it writes to `dist`.
- At audit time, `main` was one commit ahead of `origin/main` at `2047212` (“Complete M0 security remediation and migration baseline”). Seven tracked files were already modified before this task. Those user-owned edits and the M0 commit were preserved.
- The source-of-truth implementation cannot be inferred safely from the existence of the two app stacks alone. A deployment owner must confirm it.

## 2. Existing application architecture

| Area | Current source evidence | Assessment |
|---|---|---|
| React client | React 18, TypeScript, Vite, Wouter, TanStack Query; client entry is `client/src/main.tsx`, route switch is `client/src/App.tsx`. | Retain. App and route concerns are currently concentrated in one root component. |
| Express server | `server/index.ts` creates the Express app, body parsers, session middleware, request logging, routes, and static/Vite serving. `server/routes.ts` contains the API registration function. | Retain and modularize by domain without splitting services. |
| Data access | `shared/schema.ts` is the Drizzle schema and Zod validation source; `server/storage.ts` contains `IStorage`, in-memory storage, and PostgreSQL storage implementations. | Retain the interface; reduce duplication and separate domain operations incrementally. |
| PostgreSQL | `server/db.ts` and `drizzle.config.ts` contain target confirmation checks. `migrations/0000_m0_initial_baseline.sql` is a tracked baseline. | No database operation was performed during this audit. Preserve the baseline; make later schema changes additive, reviewed migrations only. |
| Authentication | Express session cookie, PostgreSQL session store when a database is configured, password authentication, OTP registration, and server-side auth/role middleware are present. | A useful M0 foundation, but route UX, role taxonomy, input contracts, and integration tests need follow-through. |
| Query/API client | `client/src/lib/queryClient.ts` centralizes fetch/query behavior. TanStack Query defaults to no retries, no focus refetch, and infinite staleness. | Reuse, then make freshness, error mapping, and mutation invalidation explicit per query. |
| UI | Tailwind CSS, CSS variables, and Radix/shadcn-style primitives under `client/src/components/ui`. | Refine and standardize; do not replace the component library wholesale. |
| Parallel Python app | `app/main.py`, `main_app.py`, `run.py`, `app/models.py`, `app/crud.py`, templates, and static CSS implement a second FastAPI/Jinja surface. The observed FastAPI app uses in-memory examples and mock session state; it does not use the TypeScript API/storage. | Treat as a separate legacy/demo application with unclear deployment status. Reconcile ownership and deployment before retiring or extending it. It is not a substitute for the production React/Express platform. |

### Current code organization and maintainability

- `server/routes.ts` is a large route-registration module (about 1,550 lines); `server/storage.ts` is a large dual-implementation module (about 2,650 lines). Moderation, announcements, authentication, and user activity share these files.
- The schema, inferred database types, and some Zod inputs share `shared/schema.ts`. This is a useful client/server contract seam, but schema-derived output types are not consistently used in pages.
- The `MemStorage` and `DatabaseStorage` implementations duplicate many operations. Keep memory storage for intentional local/test use only; add contract tests before changing either implementation.
- Page components frequently issue their own query, manage loading, and compose headers/footers. The existing UI primitives offer a path to consistent layouts without a rewrite.
- The repository also contains a Python `app/database.py`/SQLAlchemy model/CRUD set and a separate demo in-memory runtime. They do not appear in the Node scripts; whether any external deployment invokes them remains unresolved.

## 3. Existing page and route inventory

### Route behavior today

`client/src/App.tsx` exposes these Wouter routes after authentication:

| Route(s) | Current page/capability | Product status |
|---|---|---|
| `/`, `/dashboard` | Role-selected user, creator, or admin dashboard. | Authenticated only; the product homepage is not rendered here. |
| `/user-dashboard`, `/creator-dashboard` | Explicit basic member/creator dashboards. | Present; not a complete workspace. |
| `/jobs`, `/jobs/:id` | Job directory and detail. | Present; no application workflow. |
| `/courses`, `/courses/:id` | Course catalogue and detail. | Present; no payment/checkout system. |
| `/events`, `/events/:id` | Event directory and detail. | Present; no community model. |
| `/articles`, `/news`, `/content`, `/content/:id` | Article/content/news discovery and detail. | Present as separate, partly overlapping content surfaces. |
| `/about`, `/privacy`, `/terms` | Static company/legal pages. | These three are the only paths explicitly public in the top-level route gate. |
| `/create-job`, `/create-course`, `/create-content`, `/create-event` | Creator authoring forms. | Present; API role checks still decide whether writes are allowed. |
| `/my-content`, `/content-status` | Creator's own items and moderation state. | Present; not an employer or organization console. |
| `/profile`, `/creator-profile` | Basic user and creator profile/dashboard surfaces. | Present but not a searchable, structured professional identity. |
| `/admin`, `/admin/announcements` | Moderation/news and announcement administration. | Present; server APIs are guarded. |
| unmatched paths | `NotFound`. | Present. |

The tracked page modules reviewed are `about`, `admin-announcements`, `admin-dashboard`, `articles`, `clean-login`, `content-detail`, `content`, `course-detail`, `courses`, `create-content`, `create-course`, `create-event`, `create-job`, `creator-content-status`, `creator-dashboard`, `creator-profile`, `dashboard`, `event-detail`, `events`, `home`, `job-detail`, `jobs`, `landing`, `login`, `my-content`, `news`, `not-found`, `privacy`, `terms`, `user-dashboard`, and `user-profile`.

### Navigation, auth, and dead/unmounted surfaces

- Signed-out navigation is not route-aware: outside the three static public paths, `Router` returns `CleanLogin` without rendering the requested route. `/login` and `/register` are listed in an unused `knownRoutes` array, not routed pages.
- `login.tsx` uses the obsolete direct-registration endpoint; the API explicitly disables it. `clean-login.tsx` is the active sign-in/OTP flow.
- Login API redirects to `/dashboard/user`, `/dashboard/creator`, or `/dashboard/admin`; `App.tsx` declares `/user-dashboard`, `/creator-dashboard`, and `/admin` instead. Reconcile these before launching any redesigned sign-in flow.
- `/admin` and creator-only page routes are not protected by a client-side route boundary. The server role guards remain the authorization boundary, but route-level access UX and redirect behavior are absent.
- `home.tsx`, `landing.tsx`, and `dashboard.tsx` are not mounted as direct routes. `App.tsx` imports `dashboard.tsx` but does not render it. `knownRoutes`, `knownDynamicPatterns`, and `isKnownRoute` do not affect route selection.
- `Navigation` has a mobile-menu icon with no click behavior. The authenticated `Header` does toggle a mobile menu, but the control does not expose expanded/controlled state to assistive technology.
- `Header`, the landing `Navigation`, and page-level headers are separate implementations. `Footer` is repeated page-by-page rather than owned by a layout.

### Target information architecture and phased availability

This is the desired route/content map, not a claim about implemented routes. Add compatibility redirects for existing paths when adopting new prefixes.

| Surface | Target sections | Phase | Why / primary user | Dependencies | Acceptance test |
|---|---|---|---|---|---|
| Public website | Home; About CyberConnect; Explore professionals; Explore organizations; Explore opportunities; Communities & events; Knowledge & research; Trust & safety; Contact; sign-in/onboarding. | M1 shell for Home/About/Trust & Safety/Contact and truthful public content; M2–M4 for entity-backed exploration. | Gives unauthenticated professionals, employers, institutions, and researchers a real, accurate first experience. | Confirm public data policy and brand/message; route inventory; existing public-safe API fields. | Signed-out direct navigation and refresh work for every M1 public route; no private data leaks; CTAs reach valid auth paths; no unsupported user/partner/statistics claims. |
| Professional workspace | Personalized dashboard; profile; network; opportunities; applications; communities; events; knowledge/research; privacy/trust settings. | M1 shared shell and current capabilities; M2 profile/network/applications; M3 communities/events; M4 research/trust surfaces. | Provides one place for an individual to maintain identity and act on opportunities. | M1 auth/layout/permission/API foundations; later domain models and privacy policy. | Role-aware navigation, deep-link and refresh coverage, keyboard and mobile tests; future workflows pass ownership/consent tests. |
| Employer workspace | Organization profile/members; jobs; candidate discovery; recruitment workflows; employer dashboard. | M1 shell seams only; M2 opportunity/candidate workflows; M3 organization membership and employer authorization. | Replaces the implicit “creator” role with accountable, company-scoped hiring workflows without prematurely changing permissions. | Approved role/permission matrix; organization ownership/membership model; application and profile-consent models. | A member can manage only authorized organization resources; candidates appear only under explicit discoverability/consent rules; state-transition tests cover applications. |
| Community/institution workspace | Organization/community profile; membership; events; community engagement; collaboration. | M1 route/layout seams; M3 domain implementation. | Allows teams, universities, and communities—not just individuals—to operate on the platform. | Organization and membership ownership, invitation/approval policy, event ownership and moderation. | Cross-tenant access tests, member role tests, event membership lifecycle tests, responsive workflows. |
| Administration and trust workspace | User/org management; content moderation; evidence review; reports/appeals; audit log. | M1 improve existing moderation and define audit contract; M3 org administration; M4 evidence, reporting, and appeals. | Gives operators accountable tools while protecting members and organizations. | Permission matrix, documented moderation/evidence standards, immutable actor/time/action record, later claim/report models. | Admin-only APIs; auditable state transitions; reviewer separation where required; report/appeal outcomes and access boundaries tested. |

## 4. Existing API and database capability inventory

### API route groups

Routes are registered in `server/routes.ts`; this table describes the current surface, not a proposed endpoint contract.

| Group | Existing operations | Status / limits |
|---|---|---|
| Authentication | OTP send/verify/resend; disabled direct registration; login/logout/current user; password change; basic profile patch. | Functional foundation; no social/SSO, structured profile editor, recovery journey, or workspace organization context. |
| Jobs | Public list/search/detail; creator/admin create and owner/admin delete. | No applications, employer accounts, candidate search, edit route, saved-job consent sharing, or structured employer relationship. |
| Courses | List/detail; creator/admin create/delete; user enrollment, progress, completion, rating. | No billing, entitlements, curriculum/lesson model, or assessed credential evidence. |
| Content/research | List/detail/create/delete/like; creators can query own moderation status. | General content types include `research-paper`, but there is no structured publication record, research profile, citation graph, peer review, or collaboration workflow. |
| Events | List/detail/create/delete; user register/attend/rate. | Event types include CTF, conference, and webinar; no group/community membership, team coordination, or host organization model. |
| News | Public list/detail; creator/admin create; admin update/delete; likes. | Publication decision is separated for admin publishing; no source provenance/review workflow beyond fields. |
| User workspace | Profile stats and views; activities; saved jobs; course/event registration; dashboard sessions. | Basic engagement tracking, not a professional social graph. Some tracking endpoints accept loosely validated bodies. |
| Administration | Pending-content queue, approve/reject, moderation history/stats; announcement CRUD/archive/analytics; recent registration summaries. | Basic moderation exists; no user/org trust claims, reports/appeals, complete audit stream, or organization admin. |
| Platform stats | Aggregates job/course/content/event/news counts and engagement values. | Computed by reading collections and reducing in application code; not a suitable high-volume analytics strategy. Do not treat this as proof of community size or verified users. |

No endpoint was found for professional connections/discovery, applications/candidate review, organizations/members, communities/memberships, reports, identity claims, evidence submission/review, appeals, or audit-log search.

### Drizzle schema inventory

`shared/schema.ts` declares 19 tables: `session`, `pending_registrations`, `auth_rate_limits`, `users`, `jobs`, `courses`, `content`, `events`, `news`, `profile_stats`, `registration_stats`, `user_activities`, `saved_jobs`, `course_enrollments`, `event_registrations`, `dashboard_sessions`, `moderation_actions`, `announcements`, and `announcement_interactions`.

Existing data relationships support a single account, authored/published content, saved jobs, course/event participation, announcements, and moderation of four content types. The `users` table has basic names, email, username, password hash, image URL, and a string role (`user`, `creator`, or `admin`). Job company is a text field; no organizations or memberships exist. There are no profile skills/experience/projects/certifications, connections, application records, organization/community/team records, research identity, verification claims/evidence, reports, or appeals.

## 5. Six-pillar capability gap matrix

**Classification definitions:** “Existing and functional” means the basic source-backed workflow exists; it does not mean the full pillar is complete. “Existing but incomplete” means a partial capability is present. “Existing but needs refactoring” means the core behavior exists but does not fit the desired foundation cleanly. “Missing” means no product implementation or committed delivery plan was found. “Planned for later” means this blueprint proposes a later milestone for a capability that is still absent; it is not implemented or committed.

| Pillar / capability | Classification | Evidence and gap | Target phase |
|---|---|---|---|
| **1. Professional Network — account identity** | Existing but incomplete | Name, email, username, optional image, and a basic profile page exist; no comprehensive editable public/professional profile. | M1 preserve basics; M2 structured profile. |
| Skills, experience, projects, certifications | Planned for later (not implemented) | No profile fields or resources for these records or their ownership/visibility. | Proposed M2; certification claims that imply trust depend on M4 evidence policy. |
| Connections and professional discovery | Planned for later (not implemented) | No connection/follow graph, search directory, or professional discovery API/page. | Proposed M2, consent-based. |
| **2. Opportunities and Talent — job listing** | Existing but incomplete | Browse/search, create, moderation, save, and delete exist; company is unlinked text and no edit/application workflow exists. | M1 foundation; M2 applications; M3 organization-backed employers. |
| Applications and recruitment pipeline | Planned for later (not implemented) | No candidate application submission, employer review, status history, or consent-scoped profile handoff. | Proposed M2; depends on profile visibility and job ownership. |
| Candidate discovery/profile sharing | Planned for later (not implemented) | No candidate search or user discovery controls. | Proposed M2; explicit opt-in and audit required. |
| Employer workflow and employer workspace | Planned for later (not implemented) | No employer accounts/workspace or recruitment tools; `creator` is not an organization-scoped employer role. | Proposed M2–M3; depends on M2 applications and M3 organization membership. |
| **3. Organization Network — company/institution/team profile** | Planned for later (not implemented) | No organization table, workspace, verified ownership, members, or role-scoped management. | Proposed M3; M1 only defines auth/context seam. |
| Organization directory and authorized management | Planned for later (not implemented) | No org discovery or membership/manager API. | Proposed M3; requires claim/ownership rules. |
| **4. Community and Events — event listings/registration** | Existing but incomplete | Event CRUD/list/detail and member registration/attendance exist; ownership is a user ID, not a community/host, and events do not have teams. | M1 refine current event UX; M3 community/host workflows. |
| Communities, memberships, collaboration | Planned for later (not implemented) | No community entity, membership, discussion, or collaboration capability. | Proposed M3; moderation and reporting dependencies. |
| CTF/workshop/conference operations | Existing but incomplete | Event type values cover these formats, but they are generic event records rather than operational event/team models. | M3. |
| **5. Knowledge and Research — articles/content** | Existing and functional (basic publishing) | Content types, authoring, review, public visibility, detail pages, views/likes exist. | M1 preserve and standardize; later improve discovery. |
| Structured research identity/publications/collaboration | Planned for later (not implemented) | A `research-paper` enum value is not a research profile, publication metadata, citation, or collaboration workflow. | Proposed M4; depends on stable profiles and moderation. |
| **6. Trust and Intelligence — authentication and access control** | Existing and functional (basic) | OTP/password auth, server role guards, and public/owner/admin resource checks exist; baseline tests cover selected security helpers. | M1 harden route/permission coverage and audit conventions. |
| Content moderation and action history | Existing but needs refactoring | Four resource types can be approved/rejected and moderation actions are recorded; validation, state-transition rules, route organization, and broader audit coverage are uneven. | M1 standardize; M4 extend to trust decisions. |
| Identity/org claims, evidence review, verification states | Planned for later (not implemented) | No claim or evidence entities, reviewer queue, decision/expiry policy, or public verification state. | Proposed M4; requires approved trust policy. |
| Abuse reporting and appeals | Planned for later (not implemented) | No report/appeal route or case-handling workflow was found. | Proposed M4; depends on moderation policy and staffing. |
| Reputation safeguards | Missing | Existing view/like/registration counts are not reputation; no scoring approach is approved. | No score is planned until evidence, fairness, and appeal policies are approved. |

## 6. Current UX and visual design assessment

### What to preserve

- The application has responsive utility-class usage, a mobile toggle in the authenticated `Header`, useful Radix-based UI primitives (buttons, forms, dialogs, tables, tabs, drawers, alerts, and more), and consistent card patterns in many existing pages.
- Tailwind/CSS variables give the team a low-cost token foundation. Keep the existing dependency stack and build a smaller semantic system over it.
- The existing creator/moderator workflows represent real capabilities and should be migrated into clearer workspace navigation rather than discarded.

### What is not yet a system

- The primary application is nearly all dark charcoal/black with bright green as primary; other pages introduce blue, purple, orange, and yellow ad hoc. `:root` and `.dark` repeat the same dark values, so there is no complete light/dark strategy.
- Glow, pulse, spinning logo, and emoji/icon decoration appear in the existing brand. They compete with enterprise information hierarchy and motion accessibility. Keep restrained brand recognition; remove constant motion and glow from core navigation and status presentation.
- System sans is used without a defined typographic scale or loaded font. Page layouts use a recurring `max-w-7xl` plus page-level spacing but no shared content-width or reading-width contract.
- Headers, nav, cards, and footers are duplicated. The public landing/navigation design and authenticated header are inconsistent.
- Forms use Radix components and labels in places, but accessible names, error associations, focus management, live status announcements, and keyboard behavior are not consistently standardized. Icon-only controls should be named and expose state. The old landing navigation's mobile icon is inert.
- Loading text and empty-result examples exist, but reusable skeleton, API error, retry, and destructive-action confirmation patterns are not consistent. Several dashboard pages can display zero/default data while a query fails.
- A static profile `achievements` array reads like earned trust signals without recording criteria or verification. The dormant home/template examples include fixed high counts and named sample listings. Do not expose them as actual platform data.
- The home/hero uses a remote Unsplash image URL. Avoid making a third-party runtime asset dependency part of the future site's critical path; use approved local assets or simple CSS treatment.

**Recommendation:** Refine/rebuild the **design system**, not the application. Retain the React/Tailwind/Radix primitives, add semantic tokens and shared layouts, and migrate page families in place. Do not attempt a cosmetic-only restyle before route access, content truthfulness, and role-aware IA are fixed.

## 7. Proposed visual design system

These are design tokens and implementation targets, not current token values. Verify contrast in-browser and with automated checks before shipping.

| Token family | Proposed light theme | Proposed dark theme | Usage |
|---|---|---|---|
| Canvas | `#F5F7FA` | `#0D1522` | App/page background; avoid pure white/black glare. |
| Surface | `#FFFFFF` | `#152236` | Navigation, cards, side panels, dialogs. |
| Raised surface | `#EEF2F7` | `#1C2C42` | Hovered/selected cards and nested panels. |
| Text primary | `#152235` | `#F2F5FA` | Headings/body. |
| Text secondary | `#536174` | `#B5C2D3` | Supporting copy; maintain at least 4.5:1 for normal text. |
| Border | `#D8E0EA` | `#36475C` | Dividers, outlines, table separators. |
| Brand/action | `#0F766E` | `#6CE2CF` | Teal, used intentionally for primary actions and selected state; dark-theme text on this action is `#0D1522`. |
| Secondary accent | `#315FA8` | `#8BB7FF` | Links/secondary data series, never the only status cue. |
| Success / warning / danger | `#176B45` / `#805400` / `#A52F35` | `#6FD6A2` / `#F3C66D` / `#FF8D91` | Pair with text/icon/status labels, not color alone. |
| Focus | A visible 2–3 px ring with offset and contrast against both surface and page | Same semantic ring, tuned for dark surface | Keyboard focus and selected controls. |

**Theme strategy:** provide complete semantic light and dark tokens, not page-specific overrides. Prefer system theme initially; persist an explicit user choice and apply it consistently across public, authenticated, and admin areas. No gradients in data-heavy screens; at most a subtle brand wash on the homepage. Respect `prefers-reduced-motion`.

**Type and spacing:** use a system UI sans stack for M1 to avoid external font calls and licensing/infrastructure coupling. Establish a clear heading/body/label/caption scale (e.g. 12/14/16/20/24/32/40 px), readable line lengths, and a 4 px spacing base with a documented 4/8/12/16/24/32/48/64 px scale. Use tabular numerals for comparable metrics and a mono face only for technical identifiers/code.

**Layout and navigation:** use a 1200–1280 px public content width, a 1280–1440 px workspace canvas with a narrower content column where useful, and a 680–760 px reading/form width. Use one public top navigation + footer; authenticated desktop uses a collapsible workspace side rail plus a compact top bar; mobile uses a labeled, keyboard-operable drawer. Admin and trust queues should prioritize dense, accessible tables, filter state, and clear record context.

**Component rules:**

- **Buttons:** primary (one main action/section), secondary, quiet/tertiary, destructive; consistent size, disabled, busy, focus, and icon-only-with-name variants.
- **Cards:** neutral surface, subtle border, restrained hover only when clickable; do not turn every panel into a raised/animated card.
- **Forms:** visible labels, hint/error association (`aria-describedby`), field-level errors, summary on submit when helpful, explicit pending/success states, and no reliance on placeholders as labels.
- **Tables:** semantic headers, row actions, sort/filter descriptions, horizontal overflow or mobile card alternative; preserve keyboard focus and pagination context.
- **Badges:** a documented set for content workflow and trust states; text/icon plus color. Never style an unreviewed claim as verified.
- **Dialogs/drawers:** existing Radix primitives, labeled title/description, focus trap/return, Escape behavior, and mobile sizing.
- **Empty/loading/error states:** distinguish no data from load failure; skeletons for layout continuity; retry and next action for recoverable errors; use polite live announcements for async outcomes.
- **Responsive breakpoints:** use existing Tailwind defaults as the baseline—640, 768, 1024, 1280 px—and verify at narrow mobile, landscape/tablet, and wide desktop. Add no new breakpoint unless a measured layout need exists.

## 8. Proposed M1 technical foundation

1. **One modular monolith.** Keep client, server, and shared schema in the current repository. Organize new and refactored code around domains—auth, profiles, opportunities, learning, content/research, events/community, organizations, and trust—while preserving existing storage and route behavior as each slice moves. Do not add services or a message broker.
2. **Separate route shells, not applications.** Create route-level public, authenticated workspace, and admin/trust layouts. Keep current paths working through redirects until routes are migrated. Load signed-out public pages without an auth query blocking render; authenticated route guards should redirect to a valid sign-in path and return to an allowed destination.
3. **Centralize route and role policy.** Define a typed route registry/navigation model and a server permission matrix. Preserve current `user`, `creator`, and `admin` behavior in M1; do not silently rename roles or broaden content creation. Creator/admin checks and owner/resource checks must remain server-enforced. UI visibility is not authorization.
4. **Define an organization-context seam, not a premature tenant model.** M1 may establish layout/provider interfaces for an optional selected workspace, but there is no current organization entity. Do not trust a client-supplied org ID or expose cross-org operations until membership, roles, and resource ownership are modeled server-side in the later organization phase.
5. **Use a typed API boundary.** Keep the existing Query Client and `apiRequest`; standardize endpoint input/output types, query parameter serialization, JSON/error parsing, request correlation, and cache invalidation. Define one error envelope with stable code, safe message, optional field errors, and request ID. Use shared Zod schemas where appropriate and return validation errors as 4xx, not generic 500s.
6. **Bound discovery/list operations.** Standardize filters, sorting, page/limit limits, and stable ordering. M1 can improve current job/content/event browsing without introducing a search service. Make URL query state bookmarkable; do not implement AI matching or expose private profile search.
7. **Build notifications on existing behavior.** Consolidate duplicate user announcement routes/handlers in a backward-compatible migration. Keep the existing announcements feature; define a notification interface and delivery/read states without building real-time infrastructure or silently changing dismissal/targeting semantics.
8. **Auditability from the start.** Continue recording moderation actor, target, previous/new state, timestamp, and reason in `moderation_actions`. Document an event contract and request/actor correlation for privileged and security-sensitive actions. Any additional persistence requires a reviewed additive Drizzle migration; do not run migrations as part of this audit.
9. **Quality gates around the existing stack.** Add focused API permission/ownership tests, route smoke tests for public/signed-in/creator/admin states, storage contract tests, and accessible component checks. Keep lint/type/build/test scripts coherent; avoid adding dependencies until a concrete gap is confirmed.
10. **Accessibility and responsive behavior are part of acceptance.** Set keyboard-first navigation, named controls, reduced motion, semantic headings/landmarks, status announcements, and mobile workflows as release criteria—not a later polish pass.

## 9. Component reuse and refactoring recommendations

| Recommendation | Why / beneficiary | Phase and dependencies | Completion test |
|---|---|---|---|
| Keep and theme existing Radix/shadcn primitives (`client/src/components/ui`). | Avoids a component rewrite and gives all audiences familiar, keyboard-capable controls. Benefits every user. | M1; token and component inventory. | Representative forms, dialogs, menus, tables, and buttons pass keyboard, focus, contrast, and responsive checks. |
| Extract one public shell, one workspace shell, and one admin shell; place footer/header in layouts. | Removes navigation drift and route-by-route duplication. Benefits signed-out visitors, professionals, creators, and admins. | M1; canonical route map. | Each page mounts exactly one shell; navigation tests cover desktop and mobile; direct route refresh works. |
| Extract shared listing/detail primitives for jobs, courses, events, and content, retaining domain-specific fields. | Makes filters, empty/error/loading and pagination consistent without flattening real differences. Benefits readers and publishers. | M1; API query/error contracts. | Shared behavior is covered in component tests and existing per-domain actions still work. |
| Replace `any` and unsafe casts in touched slices with schema-inferred DTOs; add typed form boundaries. | Reduces runtime contract drift. Benefits maintainers and users who depend on valid content. | M1 incrementally; shared validation schemas. | TypeScript check passes; no API response reaches a page without an explicit type. |
| Keep `IStorage`; add parity/contract tests before splitting the duplicate implementations. | Avoids hidden development-vs-Postgres behavior divergence. Benefits all workflows. | M1; test fixtures not connected to production DB. | The same read/write contract suite passes for memory storage and a separately provisioned test DB when available. |
| Identify, document, then isolate the Python demo entry points. | Prevents two sources of truth and accidental deployment of mock auth/sample records. Benefits users and operators. | M1 decision; deployment-owner confirmation. | Deployment docs and start commands identify one production app; demo has an explicit local-only boundary or owner-approved retirement plan. |

Do not delete `home`, `landing`, `dashboard`, `login`, or legacy Python files as “dead code” until route usage and deployment ownership are confirmed. Remove only after usage evidence, compatibility plan, and approval.

## 10. Security and permission considerations

- **Preserve M0 protections.** The source includes same-origin checks for `/api` mutations, secure session settings/secret validation, fresh user loading, role middleware, resource visibility checks, OTP hashing/rate controls, body-size limits, and guarded DB-target configuration. The existing security test suite passes. These are foundations, not proof of end-to-end production security.
- **Authorization matrix before role expansion.** Existing roles are `user`, `creator`, and `admin`; `creator` can create across jobs, courses, content, and events. Document who may list/read/create/edit/delete/moderate each resource before introducing employer, institutional, community-manager, or reviewer capabilities. Keep every check server-side and tied to the requested resource.
- **Resource-level access and consent.** Future candidate discovery and profile sharing must have explicit discoverability defaults, recipient/scope, revocation behavior, and audited access. Do not infer consent from account creation or a creator role.
- **Organization isolation.** Future org routes must resolve active membership and permission on the server for every resource operation; never authorize from a selected client workspace, URL slug, email domain, or display name alone.
- **Trust workflow separation.** Identity/organization claims require evidence classification, secure upload/storage rules, reviewer authorization, retention/deletion policy, audit history, status expiry/revocation, appeal route, and public disclosure policy before badges or trust claims ship. M1 should define the contract, not claim verification.
- **Validation and error handling.** Several endpoints use Zod, but validation and error mapping are not uniform; tracking/action routes accept loosely typed values. Standardize schemas, maximum lengths, enum/range checks, URL scheme/host policy, and consistent 4xx responses. Avoid reflecting sensitive internals in errors/logs.
- **Session and account lifecycle.** Test session invalidation on logout/account change, password-change policy, role changes, session expiry, OTP replay/race behavior, and email-provider failures. Confirm cookie behavior behind the actual proxy/deployment without exposing cookies or credentials.
- **External content and media.** The existing content fields accept URLs, while the app has no controlled upload service. M1 should accept only explicitly supported safe URL schemes and bounded content. Do not add a paid media vendor or arbitrary HTML rendering as part of this plan.
- **Audit evidence vs counters.** Views, likes, follower-like counters, and event attendance are not identity assurance, reputation, or workforce outcomes. Label counters with their source and definitions; do not turn them into trust scores.
- **No production data or DB action in this task.** Any future migration, seed, branch change, or live verification requires its own approved operator and target-specific procedure; this report did none.

## 11. Performance and accessibility improvements

| Improvement | Why / beneficiary | Phase and dependencies | Acceptance / test |
|---|---|---|---|
| Add server pagination and bounded query sizes to current listing APIs; avoid downloading every row and filtering all jobs in the browser. | Limits response size and render cost for professionals browsing jobs and content. | M1; query contract, stable sort/index review. | Large fixture remains within response/page limits; page/filter state is deterministic; performance budget is recorded. |
| Replace `/api/platform/stats` repeated full-collection loads with bounded database aggregates or remove it from non-admin dashboards until needed. | Avoids request cost growing with total content and prevents unsupported “live” claims. | M1 for user-facing truthfulness; metrics optimization before volume. | Query plan/fixture confirms bounded reads; values reconcile to the defined eligible records. |
| Set query freshness/refetch per data class instead of infinite global staleness; preserve deliberate cache behavior. | Avoids stale moderation, profile, and announcement state. Benefits users and admins. | M1; query inventory. | Mutations and session changes refresh only the dependent queries; tested stale/refresh behavior. |
| Add code splitting by public/workspace/admin route and lazy-load chart/editor-heavy areas if bundle analysis warrants it. | Keeps initial public experience lean. Benefits visitors on mobile/slow networks. | M1 after baseline measurement; no new paid service. | Record baseline and verify reduced initial JS without route regressions. |
| Audit images, external links, and fonts; use local/optimized approved assets where practicable. | Reduces third-party dependence and layout shifts. Benefits visitors and privacy. | M1; asset approval and licensing. | No critical-path remote image/font request; image sizing/alt and layout-shift checks pass. |
| Keyboard, focus, contrast, reduced-motion, screen-reader, and responsive test pass. | Makes public entry, application forms, moderation queues, and later trust workflows usable to more people. | M1; design tokens and shell. | WCAG 2.2 AA target for new/refactored journeys; automated scans plus manual keyboard/screen-reader review at mobile and desktop. |
| Standardize skeleton/empty/error/retry states and announce async outcomes. | Prevents failure from looking like zero records or success. Benefits all users, especially assistive-technology users. | M1; typed API errors. | Simulated 401/403/4xx/5xx/network, empty, loading, and success cases produce distinct accessible states. |

No performance benchmark, bundle analysis, browser automation, screen-reader test, live API test, or database query-plan test was run for this source-only audit.

## 12. M1 implementation backlog with priorities

The following is a proposed sequence, not work performed in this audit. “Tests” are acceptance criteria for the future work item.

| Priority / item | Change and why | Beneficiary | Phase | Dependencies | Completion / test criteria |
|---|---|---|---|---|---|
| **P0 — M1.1 Resolve runtime/source of truth** | Document whether the Node app is the only production target; identify any deployment that invokes FastAPI/Jinja. Make the Python implementation explicitly local/demo-only or plan its owner-approved retirement; do not delete it now. | Operators and every user protected from mock auth or sample data. | M1 | Founder/deployment owner confirmation; inventory hosting/start commands. | One documented production start/build path; deployment smoke test hits the intended app; no unresolved ambiguity about mock data/auth being internet-facing. |
| **P0 — M1.2 Repair route and auth contract** | Define public/private routes, valid sign-in callback paths, role-aware page boundaries, and compatibility redirects. Fix the mismatch between login API redirects and Wouter routes; mount the intended public homepage. | Visitors, new registrants, returning users, creators, admins. | M1 | M1.1; route inventory; keep current permissions. | Test direct load, refresh, signed-out access, sign-in success/return, sign-out, 404, and each role's `/`/dashboard path; no redirect to missing route. |
| **P0 — M1.3 Establish accurate public website** | Build public Home/About/Trust & Safety/Contact shell and make public routes genuinely reachable. Remove or replace fixed/fabricated counts and demo assertions; only display sourced counts after definition/approval. | Professionals, employers, institutions, media, prospective members. | M1 | Route contract; approved company/product copy; privacy-safe public fields. | Public route and SEO smoke tests; factual claim review; zero placeholder/sample records or unverified statistics in the shipped surface. |
| **P1 — M1.4 Shared shells and navigation** | Extract public, authenticated workspace, and admin layout components; unify header/footer and navigation; provide functional mobile navigation and accessible state. | All user types; especially mobile and keyboard users. | M1 | M1.2 route taxonomy; existing UI primitives. | Navigation matrix and responsive tests; one landmark/header per page; keyboard/drawer/expanded-state tests. |
| **P1 — M1.5 Tokenized visual system** | Define semantic light/dark tokens, typography, spacing, widths, focus, buttons/cards/forms/tables/badges, and motion policy; migrate core shell and high-traffic pages. | All users and designers/engineers. | M1 | Brand direction decision; M1.4. | Both themes render every core state; contrast checks pass; reduced-motion test; screenshot review at mobile/tablet/desktop. |
| **P1 — M1.6 Server permission matrix and route boundary** | Document current user/creator/admin abilities, centralize policy checks, add route-level UX guards without weakening API checks. Keep the existing role meanings. | Members, publishers, moderators, platform owners. | M1 | M1.2; current authorization behavior captured in tests. | API tests assert 401/403/owner/admin outcomes per resource; browser tests prove unauthorized pages do not present misleading controls. |
| **P1 — M1.7 API contract and validation baseline** | Standardize Zod input/output contracts, query parsing, error envelope, request ID, and validation status codes; incrementally replace `any` in changed domains. | Feature teams and users submitting/profile data. | M1 | M1.6; existing schemas; test harness. | Endpoint contract tests for valid/invalid/boundary bodies; clients show field errors and safe retry states; TypeScript check passes. |
| **P1 — M1.8 Search/list foundation** | Add bounded, paginated, bookmarkable filters for current listings and return only fields needed by directory cards. No search engine or AI matching. | Job, event, course, and knowledge explorers. | M1 | M1.7; API sort/filter decisions. | Query-bound, page-bound, stable ordering, filter round-trip, and empty/error/loading tests; no unbounded list response. |
| **P1 — M1.9 Tests and engineering gates** | Add route smoke, API permission/ownership, storage contract, and focused UI accessibility tests; document a non-DB local test path. | Users and maintainers. | M1 | Route and API contracts; no production DB required. | CI/local documented checks cover new M1 journeys; security tests remain passing; type/build checks pass on the supported Node version. |
| **P1 — M1.10 Moderation/audit contract** | Preserve existing moderation semantics; make transitions validate supported type/ID/reason, actor and previous/new states, and consistent audit output. Define how future sensitive actions join the audit stream. | Creators, administrators, people whose content is moderated. | M1 | M1.6, M1.7; additive migration review if persistence changes. | Tests verify invalid transitions, unauthorized requests, audit actor/target/state/reason, and no success-shaped fallback. No migration executed until separately approved. |
| **P2 — M1.11 Refactor by feature slice** | Split the large route/storage modules gradually into domain modules while keeping the modular monolith and `IStorage`; do not combine this with unrelated product changes. | Engineering team; users through safer iteration. | M1 | Test coverage and API/permission baseline; source-of-truth decision. | Per-slice tests show unchanged behavior; no feature removal; type check and production build pass after each slice. |
| **P2 — M1.12 Notification foundation** | Choose one compatible user-facing announcement path, keep admin functionality, standardize response/error/query behavior, and specify future notification delivery/read semantics. | Existing members and admins. | M1 | API contract; backward-compatibility and dismissal semantics. | Existing targeted/dismiss/view/click flows remain correct; duplicate endpoint paths are covered or compatibility-mapped; no fake realtime delivery. |
| **P2 — M1.13 Platform claims and metric policy** | Inventory every visible counter, “active”/“popular”/achievement label, and marketing assertion; show only traceable data or explicitly label examples as examples. | Prospective members and platform trust owners. | M1 | Approved definitions and data source; public website owner. | Each displayed metric has source, definition, timestamp/eligibility and owner; no fabricated figures or unearned badges in production views. |

## 13. Dependencies and acceptance criteria by milestone

| Milestone | Scope and reason / beneficiaries | Dependencies | How completion is tested |
|---|---|---|---|
| **M1 — Platform foundation** | Accurate public site; repaired routing; shared layouts/tokens; stable auth/permission/API conventions; accessible responsive states; current features preserved; test and audit foundations. Benefits every stakeholder and unblocks later domain work. | Founder approval of source-of-truth/deployment, public content, visual direction, and role semantics; no schema deployment implied by this report. | Route/auth matrix, API/error/permission tests, visual/accessibility tests, response-size checks, type/build/test gates, and review of all public claims. |
| **M2 — Professional identity and opportunity workflows** | Structured professional profiles, skills/experience/projects, privacy controls, connections/discovery, job application submission and employer review, consent-based candidate sharing. Benefits cybersecurity candidates and hiring teams. | Stable M1 profile/auth/search contracts; privacy/consent policy; application lifecycle, retention, and employer ownership rules. | Profile visibility/consent matrix; negative cross-user access tests; application state-transition and notification tests; revocation and export/delete scenarios. |
| **M3 — Organization, employer, community and institution workspaces** | Organization profiles/membership/roles, company-backed job ownership, employer dashboard, community membership, event host context, basic collaboration. Benefits companies, universities, communities, and their members. | M2 identity and opportunity ownership; approved org verification/claim policy; membership invitation/approval and administrator model. | Tenant-isolation tests for every read/write; role-change/revocation tests; org-member lifecycle tests; event authorization and moderation tests. |
| **M4 — Trust operations and research ecosystem** | Evidence submission/review, identity/org claim statuses, reports/appeals, disclosure/revocation/expiry, safer reputation signals; structured research profiles/publications/discovery/collaboration. Benefits members, organizations, moderators, and researchers. | Documented evidence standards, review authority/separation, appeal and retention policy; M2 profiles/M3 organizations; moderation staffing and security review. | Evidence access/retention tests; actor/time/provenance audit; reviewer/appeal state tests; false-positive/appeal handling; publication provenance and discovery privacy tests. |
| **M5 — Scale and optional premium capabilities** | Advanced analytics, optional AI matching, extensive messaging, billing/paid entitlements, high-volume integrations only if validated by real usage and approved economics. Benefits established users/operators if product-market need exists. | Product evidence, privacy and fairness review, reliability/cost case, explicit business/legal approval; vetted providers if needed. | User-outcome and fairness evaluation, opt-in and explainability controls, billing reconciliation/security tests, measured SLO/load budget. No such work is M1. |

## 14. Testing strategy

**Current baseline:** one server Node test file, `server/security.test.ts`, with 8 tests for origin checks, OTP hashing/format, session secret checks, role checks, visibility, and news publication policy. Audit commands: `npm test` passed all 8; `npx tsc --noEmit --incremental false` passed. No test suite for React routes/pages, Express endpoint integration, storage parity, browser behavior, accessibility, or live database behavior was identified in the tracked source inventory.

**M1 test layers (all non-production targets):**

1. **Unit tests:** route resolver/redirect policy, permission matrix, Zod request schemas, API error parser, search/query bounds, theme preference, and reusable accessibility states.
2. **API integration tests:** Express test app with deterministic test storage; verify signed-out/user/creator/admin status, ownership and unpublished-resource boundaries, validation/error contracts, and session lifecycle. Never run these against Neon production.
3. **Storage contract tests:** identical behavior for `MemStorage` and an explicitly provisioned isolated test PostgreSQL database when available. Do not add automatic DDL or implicit database selection in tests.
4. **Frontend route tests:** every public and authenticated target path, direct refresh, callback return path, 401/403, not-found, and valid role navigation. Ensure public routes never require an auth fetch to paint.
5. **Accessibility checks:** automated scan for new/refactored routes plus manual keyboard and screen-reader review; contrast matrix; visible focus; mobile drawer behavior; reduced-motion mode; form error announcement; semantic tables.
6. **Responsive/visual checks:** representative 360–390 px mobile, tablet, 1280 px desktop, and wide layout. Use deterministic data; never seed fictitious people or organizations into production.
7. **Performance checks:** baseline initial JS and route load, query response sizes and counts, pagination behavior, and aggregate query plans. Establish thresholds before claiming improvement.
8. **Release gate:** supported Node version; typecheck, lint (if configured), unit/integration/UI tests, production build, and manual route/auth/permissions checklist. Build and database migration should be separate controlled operations.

## 15. Explicit M1 scope exclusions

- No full rewrite, framework replacement, microservices, new paid service, or new infrastructure.
- No advanced AI/algorithmic matching, extensive messaging, billing/checkout, marketplace payout, or enterprise-scale analytics.
- No implementation of social connections, employer applications/candidate discovery, organizations/teams, communities, research graph, evidence verification, reports/appeals, or reputation scoring as complete products in M1. M1 may create safe route/API/design seams and document later dependencies.
- No fictitious users, organizations, testimonials, partnerships, traffic, verified claims, activity records, or performance claims.
- No unapproved role rename, permission expansion, feature removal, or public-profile default change.
- No database schema change or migration execution in this audit; no `db:push`, DDL/DML, seed, Neon branch change, production configuration change, deploy, commit, or push.
- No change to source code or to the pre-existing worktree edits.

## 16. Risks and unresolved decisions

### Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Wrong runtime is deployed or Python demo is exposed. | Mock authentication, in-memory data loss, inconsistent site/API behavior. | Founder/deployment owner confirms production entry point before M1 release; label or isolate demo explicitly. |
| Routing remains inconsistent while redesign proceeds. | Users cannot reach public pages or land after successful sign-in. | P0 route map and role-specific redirect tests before visual rollout. |
| Creator permission is assumed to mean employer authority. | Unverified individuals can publish jobs or employer data may not be scoped correctly. | Preserve current behavior until role matrix is approved; model organization membership separately in M3. |
| Old fake/demo figures are reused as marketing proof. | Misleading users and undermining the trust promise. | Audit public copy and metrics; require metric provenance and product-owner sign-off. |
| “Verified” becomes a decorative badge without evidence operations. | False assurance and reputational/legal harm. | Do not expose verification UI until policy, review, appeals, retention, and audit are operational. |
| Feature-rich schema is added before workflows/policies. | Data migration risk and brittle unused models. | Incremental domain design based on approved workflows; additive reviewed migrations; no schema push. |
| Monolithic route/storage modules are rewritten in one pass. | Regressions to existing content, moderation, sessions, and permissions. | Characterization tests and one domain slice at a time; no broad rewrite. |
| Discovery/search exposes sensitive profile fields. | Privacy and safety breach. | Explicit field allowlists, consent defaults, server-side resource checks, and negative tests before M2 discovery. |
| Accessibility is treated as post-launch polish. | Excludes users and raises cost of redesign. | Put keyboard/contrast/mobile checks in M1 acceptance criteria. |

### Founder/product decisions to approve

1. Which runtime and deployment are authoritative: React/Express or a separate Python demo? Is any existing deployment still pointed to Python?
2. Is the public website intended to be indexable before authentication, and which profile/org/opportunity fields may be public?
3. Does “creator” remain a content-publishing role, gain employer capabilities, or remain unchanged while organization membership is introduced? The recommended default is preserve existing role semantics until a permission matrix is approved.
4. Which audience is the first M1 design priority (candidate, employer, institution, community, researcher, or platform operator), and what is the M1 launch success measure? Do not use fabricated baseline numbers.
5. Approve visual direction, light/dark default, brand palette, and any logo/asset usage. Recommendation: restrained teal/navy, light-first public site, complete optional dark theme, no constant glow or motion.
6. What is the intended public handling of contact/support requests and account/privacy requests? No helpdesk vendor is assumed.
7. Before M2, approve professional-profile discoverability defaults, consent granularity, data retention/export/deletion expectations, and candidate access revocation.
8. Before M3/M4, approve organization claim evidence, who may approve claims, community moderation responsibility, verification expiration/revocation, appeals and service expectations, and evidence retention/access.
9. Confirm whether paid courses are a real product; current price/enrollment fields do not provide checkout or payment. Do not market paid access as functional until an approved billing design exists.
10. Confirm supported Node/runtime and release gates; the source audit type-check and unit tests ran locally, but production build/browser/database integration was not run.

## 17. Source files inspected and audit references

The source inspection covered:

- **Client routes and entry:** `client/src/App.tsx`, `client/src/main.tsx`, `client/index.html`.
- **Client pages and layouts:** all 31 tracked `client/src/pages/*.tsx` modules listed in Section 3; `client/src/components/Header.tsx`, `navigation.tsx`, `footer.tsx`, `hero.tsx`, `GlobalAnnouncements.tsx`, content/course/event/job/news section components, and `back-button.tsx`.
- **Client foundations:** `client/src/hooks/useAuth.ts`, `client/src/lib/queryClient.ts`, `client/src/index.css`, and the tracked Radix/shadcn-style components in `client/src/components/ui/`.
- **Server and security:** `server/index.ts`, `routes.ts`, `storage.ts`, `auth-middleware.ts`, `session.ts`, `csrf.ts`, `otp.ts`, `db.ts`, `platform.ts`, `static.ts`, `email.ts`, `secrets.ts`, `news-publishing.ts`, and `security.test.ts`.
- **Data and build:** `shared/schema.ts`, `migrations/0000_m0_initial_baseline.sql` (existence/inventory only), `package.json`, `tsconfig.json`, `vite.config.ts`, `tailwind.config.ts`, `postcss.config.js`, and `drizzle.config.ts`.
- **Parallel app:** `app/main.py`, `app/models.py`, `app/schemas.py`, `app/crud.py`, `app/database.py`, `main_app.py`, `run.py`, `templates/base.html`, `templates/index.html`, `templates/dashboard.html`, `static/css/style.css`, and `pyproject.toml`.
- **Existing M0 reference:** `docs/audits/M0_CONSOLIDATED_COMPLETION_REPORT.md` was consulted as context only; conclusions above are based on current source, not historical assertions.

The only file created for this task is this report. No application code, schema, migration, environment, database, deployment, or existing user change was modified.
