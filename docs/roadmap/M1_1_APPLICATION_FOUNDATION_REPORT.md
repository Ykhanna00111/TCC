# CyberConnect M1.1 — Application Foundation Report

## Executive summary

The founder-authorized architecture is now represented by a coherent React/Vite client and Express API entry point. The public homepage is reachable at `/` without authentication, public discovery routes remain public, authentication has canonical `/login` and `/register` routes, and authenticated workspaces now use role-aware client guards and a shared shell. Existing Express authorization middleware remains authoritative; this work does not change API permissions or database structures.

The repository also contains two separate FastAPI/Jinja entry points with demo data and mock session state. Repository launch configuration points to the Node app, but repository evidence cannot rule out an external Python deployment. The Python implementation is retained pending owner confirmation and a retirement review. A deployment-command mismatch is also unresolved: Replit deployment runs `dist/index.cjs`, while the package build/start scripts produce and run `dist/index.js`. Deployment configuration was intentionally not changed.

## Canonical runtime and ownership evidence

**Canonical application:** React + TypeScript + Vite, served by Node.js/Express, with PostgreSQL and Drizzle.

| Evidence | Finding |
|---|---|
| `client/src/main.tsx` and `client/src/App.tsx` | React/Vite browser entry and application router. |
| `server/index.ts` | Express startup, session setup, API registration, and production static serving. |
| `package.json` | `dev` starts `tsx server/index.ts`; `build` runs Vite and bundles the Express entry; `start` runs `dist/index.js`. |
| `.replit` | The project workflow runs `npm run dev`. Python is listed as an available module, but no Python command is configured as the workflow. |
| `server/static.ts` | Production serves the Vite output and falls back to `index.html` for browser routes, supporting refresh/deep links. |

### Separate Python implementation

- `run.py` invokes `uvicorn` with `app.main:app`.
- `app/main.py` is a FastAPI/Jinja implementation with an in-memory data store, sample records, and simplified mock session authentication.
- `main_app.py` is another standalone FastAPI/Jinja app, also using in-memory examples and mock session behavior.
- `templates/`, `static/`, and `pyproject.toml` support the Python app. The manifest includes FastAPI/Uvicorn, Jinja, SQLAlchemy/Alembic, PostgreSQL, authentication, and related dependencies; their presence does not establish that the current Python entry point uses durable PostgreSQL storage.
- The tracked package scripts, `.replit` run workflow, and repository deployment configuration do not show an active Python launcher. This establishes repository intent, **not** whether a separate hosting workflow or external consumer exists.

**Retirement requirements:** keep the Python implementation intact until the deployment owner confirms it is not serving traffic, external references and data ownership are checked, any needed records/assets are retained, and a reviewed retirement change removes the entry points, Python-only dependencies, templates/static assets, and documentation together. Do not treat its sample records or mock authentication as production behavior.

### Deployment discrepancy requiring follow-up

`.replit` deployment configuration runs `node ./dist/index.cjs`; `npm run build` emits `dist/index.js`, and `npm start` runs that `.js` file. No production/deployment configuration was changed. The deployment owner must confirm the actual production command and validate it before deployment. The founder’s Node architecture decision is accepted, but this repository-level filename mismatch remains an operational risk.

## Existing architecture and capability boundaries

The application remains a modular monolith: the Vite React client calls the Express API, which uses existing storage abstractions and Drizzle/PostgreSQL. Authentication uses the existing session and OTP implementation. Existing job, course, event, content/news, profile, creator, and moderation functions were retained; no schema, migration, database write, new production backend, dependency, or external service was added.

Existing API authorization continues to enforce permissions:

- Unauthenticated requests are rejected by `requireAuth` / role middleware where required.
- Job/course/content/event authoring routes retain their `creator`/`admin` checks.
- Administrator and announcement operations retain administrator-only API checks.
- Creator submission-status data remains protected by the server’s creator-only middleware.
- Public GET discovery endpoints and existing resource visibility checks remain in place.

Frontend route guards are additional navigation/access UX only. They are not used as a replacement for API authorization.

## Route inventory

### Before M1.1

The committed router exposed `/about`, `/privacy`, and `/terms` as public-only routes. The root route was inside the authenticated router and selected a role dashboard; signed-out visitors saw the login form instead of the homepage. Jobs, courses, events, articles, news, content, profiles, creation tools, dashboards, and administration were also reached through the authenticated router. `/login` and `/register` appeared in an unused known-route list but had no matching route definitions. `/dashboard/admin`, `/dashboard/creator`, and `/dashboard/user` were not declared, despite the login response directing users to those paths. The old route guard did not apply distinct frontend role checks to the authenticated route collection.

### After M1.1

| Route(s) | Boundary and destination |
|---|---|
| `/`, `/about`, `/privacy`, `/terms` | Public site and legal pages. |
| `/jobs`, `/jobs/:id`, `/courses`, `/courses/:id`, `/events`, `/events/:id` | Public opportunity, course, and event discovery/details. |
| `/articles`, `/content`, `/content/:id`, `/news` | Public knowledge/content/news pages; `/content` continues to use the existing Content page. |
| `/login`, `/register` | Public authentication routes sharing the existing OTP-capable login component. |
| `/dashboard` and `/dashboard/{user,creator,admin}` | Authenticated compatibility redirects to the current user’s canonical workspace; the requested role in the URL cannot override the actual role. |
| `/user-dashboard` | Authenticated `user` role only. |
| `/creator-dashboard`, `/creator-profile`, `/content-status` | `creator` role only; submission status agrees with the creator-only API. |
| `/create-job`, `/create-course`, `/create-content`, `/create-event`, `/my-content` | `creator` or `admin`, matching the existing authoring/API boundary. |
| `/profile` | Any authenticated role. |
| `/admin`, `/admin/announcements` | `admin` role only. |
| Any unmatched path | Public 404 experience, including for signed-out visitors. |

Refresh support for these client routes is provided by the existing Express/Vite SPA fallback, not by new server routes.

## Authentication and authorization flow

1. `useAuth` resolves the existing `/api/auth/user` session query. Public pages render without waiting for an authenticated user.
2. A signed-out visitor may open `/login` or `/register`; registration uses the existing email OTP flow and then returns the user to the login route.
3. Login continues to use the existing `/api/auth/login` endpoint and session regeneration/persistence. The server now uses the shared role-to-workspace mapping for its `redirectTo` response.
4. The client also selects the destination from the returned user role rather than trusting an arbitrary redirect string: admin → `/admin`, creator → `/creator-dashboard`, user → `/user-dashboard`.
5. Protected workspace routes wait for session resolution, redirect unauthenticated users to `/login`, and send authenticated users without the required role to their own canonical workspace.
6. API role/resource checks remain on the server and unchanged.

The login flow does not preserve an originally requested protected URL for post-login return; successful authentication goes to the role’s workspace. This can be considered separately if product requirements call for return-to-destination behavior.

## Layouts, navigation, and component reuse

- Added `PublicLayout` and `WorkspaceLayout`, coordinated by `ApplicationShellContext`.
- Existing page-level `Header` and `Footer` calls are suppressed inside the shared layout to avoid duplicate navigation/footer output while avoiding a broad page rewrite.
- The public navigation now points only to implemented routes, includes working desktop/mobile links, and exposes accessible menu state and a skip-to-content link.
- The workspace header links to a real role workspace and retains creator/admin authoring navigation. Its mobile menu now exposes role-appropriate destinations and accessible expanded state.
- The landing page uses existing jobs, courses, content, events, and news sections, without the separate sample-statistics homepage. The hero’s primary action points to registration. The About page no longer contains fabricated member/job/course/content totals, course cards no longer imply a 5-star rating when none is present, and listing counts/participant totals no longer add unsupported `+` qualifiers.
- The existing OTP login component is shared by the canonical login and registration routes. The obsolete direct-registration form was replaced with a wrapper around that flow.
- Unknown routes render the existing 404 experience inside the public shell.

No placeholder directory, organization, employer, trust, or research feature was added. Those routes remain deferred until their product and authorization requirements are ready.

## Role and permission behavior

| Role | Client workspace routes | Authoring | Administration |
|---|---|---|---|
| Signed out | None; redirects to `/login` for protected routes | None | None |
| `user` | `/user-dashboard`, `/profile` | None | None |
| `creator` | `/creator-dashboard`, `/creator-profile`, `/content-status`, `/profile` | Existing create/manage routes | None |
| `admin` | `/admin`, `/profile` | Existing create/manage routes where server permits | `/admin`, `/admin/announcements` |

Registration continues to offer only the existing user and creator account types. No employer, community-institution, or verification role was invented. The frontend role matrix is tested as routing policy; actual API access remains governed by existing Express middleware.

## Files changed for M1.1

- `client/src/App.tsx` — public/protected route definitions, workspace guards, canonical auth routes, compatibility redirects, and 404 fallback.
- `client/src/components/PublicLayout.tsx`, `WorkspaceLayout.tsx`, `layout-context.ts` — reusable shell foundations.
- `client/src/components/navigation.tsx`, `Header.tsx`, `footer.tsx` — public/workspace navigation, layout integration, and accessible mobile controls. `Header.tsx` already contained user changes before M1.1; those type-safety edits were preserved while adding shell behavior and routes.
- `client/src/components/hero.tsx`, `client/src/components/courses-section.tsx`, `jobs-section.tsx`, `events-section.tsx`, `client/src/pages/landing.tsx`, `about.tsx`, `not-found.tsx` — homepage entry actions, truthful public content, accurate displayed counts/ratings, public shell compatibility, and semantic 404 behavior.
- `client/src/pages/clean-login.tsx`, `login.tsx` — URL-coherent OTP login/registration and safe role-based redirects.
- `client/src/lib/route-access.ts`, `shared/auth-routing.ts` — shared route-access policy and role destination mapping.
- `server/routes.ts` — login response now uses the shared role destination mapping; no other API authorization was changed.
- `server/security.test.ts` — route policy, role destination, and server middleware tests.
- `docs/roadmap/M1_1_APPLICATION_FOUNDATION_REPORT.md` — this report.

The other pre-existing user-modified files remain untouched: `client/src/pages/admin-announcements.tsx`, `client/src/pages/admin-dashboard.tsx`, `client/src/pages/articles.tsx`, `client/src/pages/dashboard.tsx`, `server/storage.ts`, and `shared/schema.ts`. The existing M0 security remediation commit was not altered. No commits or pushes were made.

## Tests and build results

- `npm test` — **passed, 11/11 tests**. Covers route access classification, role destinations, server role middleware, and existing security tests.
- `npm run check` — **passed**.
- `git diff --check` — **passed**.
- A production client build (`vite build`) and Express bundle (`esbuild`) completed successfully in an isolated temporary output directory so the pre-existing ignored `dist/` output would not be overwritten. Vite reported the existing application bundle is about 919 kB minified (243 kB gzip), above its 500 kB chunk warning threshold.
- A local preview smoke check returned the built homepage HTML and HTTP 200 for `/jobs`, confirming the SPA deep-link fallback serves the client shell.
- The literal `npm run build` command was not run because its configured output would replace existing ignored build artifacts. The equivalent build steps were run with isolated output paths instead.
- No Express server was started: its startup initializes session infrastructure and scheduled auth-state cleanup. No migration, `db:push`, SQL write, database connection, environment/production configuration change, or Neon change was performed.

## Deferred functionality and remaining decisions

- Organization/employer workspaces, employer-specific roles, candidate discovery, applications, and consent-based profile sharing.
- Professional connection graphs and discovery, community memberships and management, research collaboration, verification/evidence workflows, appeals, and trust/reputation features.
- Notifications, advanced matching, enterprise analytics, billing, and extensive messaging.
- Full visual redesign, design-token system, and browser/accessibility automation beyond the structural landmark/navigation improvements in this phase.
- Deployment owner confirmation of the `.replit` `index.cjs` versus package `index.js` mismatch before production use.
- Deployment/owner evidence establishing whether any external workflow still invokes FastAPI/Jinja before Python retirement.
- No M1.2 work is included; review and approval of this foundation remain the next gate.

## Acceptance status

| Criterion | Status |
|---|---|
| One authoritative runtime documented | Complete: founder-approved Node/React stack and repository evidence recorded; external Python usage caveat retained. |
| Public homepage accessible without authentication | Complete: `/` is public and the built shell/deep-link preview returned HTTP 200. |
| Coherent login and registration routes | Complete: `/login` and `/register` use the existing OTP-capable flow. |
| Successful login has valid role destinations | Complete: shared role mapping matches declared workspace routes. |
| Protected workspaces enforce route roles | Complete: client guards are applied; server-side API authorization remains intact. |
| Public and authenticated shells separated | Complete: shared layouts prevent duplicate page-level headers/footers. |
| Critical routing/access policies tested | Complete: focused route-policy and server middleware tests pass; no browser test framework was installed. |
| Existing unrelated work preserved | Complete: pre-existing modified files were preserved; no database, deployment, Python, or generated `dist/` files were changed. |
