# M1.6.4 — Public Organization Pages

## 1. Objective

Provide a public organization page only after an authorized organization owner or administrator
explicitly publishes it. Public responses use a server-side allowlist and include only current
publicly published opportunities. Public presentation does not imply organizational verification.

## 2. Existing implementation inspected

- The organization model already contained name, website, description, industry, organization
  type, headquarters, logo URL, and an `unverified` evidence status.
- Organization profile reads and edits were authenticated and membership/permission checked.
  The profile update schema rejects evidence, identity, membership, and audit fields.
- Public opportunity discovery already restricts results to approved, published, active
  opportunities with a non-expired application deadline and returns a public projection.
- There was no public organization route or owner-controlled publication setting.
- The centralized role map grants `organization.settings.manage` to owners and administrators,
  but not legacy employers or non-administrative roles.

## 3. Changes made

- Added `organizations.public_profile_enabled`, defaulting to `false`; existing organizations
  remain private until an owner or administrator opts in.
- Added authenticated `PATCH` visibility control using the centralized settings permission,
  organization-row locking, and an audit event on state changes.
- Added a rate-limited public profile API. Private and nonexistent organizations return the same
  not-found response. Public reads use a repeatable-read transaction and return at most 20
  approved, published, active, non-expired opportunities, ordered by publication time and ID.
- Returned only an explicit organization-field allowlist. Logo URL, creator identity, membership,
  invitations, settings, audit data, applications, and internal notes are excluded.
- Reused the existing safe public opportunity projection; candidate and employer-private fields
  are not returned. Public profile responses use `Cache-Control: no-store` so browser caches do
  not retain a page after publication is withdrawn.
- Added the public organization page, responsive profile/opportunity cards, evidence-status
  wording, loading/error/empty states, and a publication control/link in the authenticated
  organization profile UI.
- Registered the public route and test in the existing application/test configuration.

## 4. Files changed

- `shared/schema.ts` — opt-in publication flag.
- `server/organization-public-routes.ts` — public profile and authenticated visibility APIs.
- `server/organization-profile-routes.ts` — returns the settings capability derived from the
  centralized policy.
- `server/opportunity-storage.ts` — public allowlisted data access, bounded opportunity query,
  locked settings update, and audit event.
- `server/opportunity-routes.ts` — exports the existing public opportunity projection for reuse.
- `server/routes.ts` — registers the public organization router.
- `server/organization-public.test.ts` — privacy projection, publication consent, authorization,
  cross-organization denial, rate-limit, and frontend route tests.
- `server/organization-profile.test.ts` — profile permission projection regression assertions.
- `client/src/pages/organization-public-profile.tsx` — public organization page.
- `client/src/pages/organization-profile.tsx` — explicit publication control and field disclosure.
- `client/src/App.tsx`, `client/src/lib/route-access.ts` — public page route and route-access rule.
- `package.json` — includes the public route tests in the configured suite.
- `migrations/0007_m1_6_4_public_organization_pages.sql` — additive publication flag migration.
- `migrations/meta/0007_snapshot.json`, `migrations/meta/_journal.json` — generated migration
  snapshot and journal entry.
- `docs/roadmap/CYBERCONNECT_MASTER_PROGRESS_TRACKER.md` — current status, evidence, and
  unapplied-migration record.

## 5. Data model and migration impact

The canonical `organizations` table adds one non-null boolean column,
`public_profile_enabled`, with default `false`. The migration is additive and preserves all
existing organization, membership, status, role, and evidence constraints. Existing records are
not made public by the migration.

`npm run db:generate` generated migration `0007` offline. The SQL was reviewed and contains only
the new column. A repeated generation check reported **No schema changes**. The migration and
snapshot remain unapplied; PostgreSQL behavior has not been verified.

## 6. API behavior

- `GET /api/organizations/:organizationId` — public, rate limited; invalid, private, and missing
  organizations return a non-enumerating 404. The response includes the approved profile fields
  and up to 20 currently public opportunities. It is marked `Cache-Control: no-store`.
- `PATCH /api/employer/organizations/:organizationId/public-profile` — authenticated strict
  `{ "enabled": boolean }` request. Returns 404 for inaccessible organizations; unsupported
  fields receive 400.
- `GET /api/employer/organizations/:organizationId/profile` now includes the
  `publicProfileEnabled` state and a centrally derived `canManageSettings` capability.

The public profile endpoint has no offset or unbounded query input. Opportunity eligibility and
projection reuse the existing public opportunity rules rather than employer application queries.

## 7. Authorization

`organization.settings.manage` is checked in storage inside the visibility update transaction.
The organization row is locked before checking permission and changing the flag. Only active
owner and administrator memberships hold this permission. Legacy `employer`, recruiter, event
manager, content manager, member, revoked, missing, and unsupported memberships cannot change
visibility. The frontend capability flag is only a UI affordance; the storage check is
authoritative.

Public profile reads are intentionally unauthenticated only when the organization opted in.
Private organizations and cross-organization mutation attempts do not reveal organization
existence through the response.

## 8. Privacy and audit controls

- The server projection is an explicit field allowlist: organization ID/name, intentionally
  published website/overview/industry/type/headquarters, and current evidence status.
- Logo URL is deliberately excluded. No owner email, membership, invitation, settings, creator,
  audit, candidate application, or internal note field is queried or returned.
- Opportunities are selected only when approved, published, active, and not past their
  application deadline. Existing public opportunity shaping is reused.
- Visibility changes write `organization_public_profile_visibility_changed` with only the new
  boolean state. Denied setting changes use the existing organization access-denied audit path;
  no candidate data or secret is logged.
- Rate limiting runs before the public profile storage read. Responses are not cacheable.
- Evidence status is explicitly labeled; current organizations remain `Unverified`. No profile
  attribute, domain, website, or logo is treated as verification evidence.

## 9. Frontend behavior

- `/organizations/:organizationId` is a public route with a profile overview, clearly labeled
  evidence status, optional HTTPS website link, and public opportunities.
- Loading, unavailable/error, empty-opportunity, and populated states are represented.
- The authenticated organization profile shows which fields publication exposes. Owners and
  administrators can publish or make the page private; other members see its current state but
  cannot change it.
- Published pages link to the existing public opportunity detail route. Candidate applications
  and internal recruitment data are not displayed.
- Layout uses the existing public shell and shared design components. A browser or visual
  automation tool was not available, so interactive/responsive visual QA is not claimed.

## 10. Tests and exact results

- Focused public/profile test command:
  `npx tsx --test server/organization-public.test.ts server/organization-profile.test.ts` —
  **8 passed, 0 failed**.
- Full configured suite (`npm test`) — **44 passed, 0 failed**.
- Tests cover private-by-default behavior, opt-in and withdrawal, public field allowlists,
  evidence status, private opportunity-field exclusion, owner/admin authorization, legacy employer
  denial, revoked/missing/unsupported membership denial, invalid mass assignment, cross-org
  denial, rate limiting before storage access, and public frontend route access.
- The route tests use in-memory storage adapters. PostgreSQL transactions, row locks, persisted
  audit events, migration application, and actual concurrent database requests are unverified.

## 11. Build, typecheck, lint, and migration checks

- `npm run check` — **passed**.
- `npm run build` — **passed**; Vite reports the existing large-client-chunk warning (JavaScript
  bundle approximately 1,006 kB).
- `npm run lint` — no lint script is configured in `package.json`.
- `npm run db:generate` — generated the additive migration offline; a repeat run reported no
  schema changes.
- `git diff --check` — **passed** after the final report and tracker edits.

## 12. Browser verification

No browser automation or interactive browser QA was available in this environment. No visual,
keyboard, or screen-reader verification is claimed. Build and route/API test results do not
substitute for browser verification.

## 13. Remaining limitations

- Independent review and explicit acceptance remain pending.
- PostgreSQL-backed verification of migration, row-locking, audit persistence, and
  repeatable-read query behavior is unavailable; migration `0007` remains unapplied.
- Browser interaction, responsive visual QA, and accessibility review remain outstanding.
- The public profile displays current evidence states using a bounded label mapping. Evidence
  workflow and review authority remain M1.6.6 scope.
- The public profile is addressed by UUID; directory/discovery, pagination/filtering, events, and
  content integration are later M1.6 subphases.
- The configured build continues to warn about the large client bundle.

## 14. Database and deployment change-control confirmation

Only offline schema inspection and migration generation were performed. No database writes,
external database access, migration applications, deployments, commits, or pushes occurred.
Migration `0007` is unapplied. Existing uncommitted M1.6.1–M1.6.3 changes were preserved.
