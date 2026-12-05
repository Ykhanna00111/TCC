# M1.6.7 — Opportunities, Events and Content Integration

## 1. Objective

Integrate organization context with existing opportunities, events, and content while preserving
individual event organizers and content authors, existing moderation authority, and candidate
privacy. The existing opportunity workflow continues to use the centralized recruitment
permissions; this subphase adds organization-scoped event and content management.

## 2. Existing implementation inspected

- Opportunity storage and routes already require active organization permissions for recruitment
  operations and scope application reads/updates to the opportunity organization.
- Event and content records previously had individual organizer/author and platform moderation
  fields, but no organization relationship or organization-scoped management API.
- Generic event and content creation routes accept individual contributions and use platform
  moderation. Public projections previously returned stored event/content rows.
- Existing content storage filters unpublised items from public lists, and individual content detail
  visibility requires approved and published content.
- The centralized role map already defines event and content permissions for the organization
  owner, administrator, event manager, and content manager roles.

## 3. Changes made

- Added nullable organization associations and organization/creation-time indexes to event and
  content models.
- Added authenticated organization event and content list/create/update/archive/publication APIs.
  Lists are capped at 50 and return `hasMore`; organization event managers can manage events, while
  organization content managers see their own authored organization-attributed content.
- Kept the authenticated individual as event organizer or content author. Event edits return the
  event to moderation. Content edits clear approval/publication and return it to moderation.
  Content publication requires prior platform approval and the authenticated author.
- Prevented generic individual event/content creation from mass-assigning an organization ID or
  moderation state. Generic creation remains individual-only.
- Public event/content routes omit raw organization IDs and expose only an organization name when
  the organization has opted into a public profile. Existing public/private event and content
  visibility rules remain in force.
- Added organization contribution UI to the employer profile, including bounded lists, event
  editing/archive, author-only content editing, approved-content publishing, and unpublishing.
- Added form workflows for organization-scoped event and content edits. Organization members cannot
  change organizer/author identity or moderation state through those forms.
- Applied the M1.6.8 review finding by requiring credential-free HTTPS URLs for organization event
  and content link/image/video fields, guarding legacy stored event/content links again before they
  become anchors, and hiding data-URL upload controls on organization forms because no safe upload
  storage exists.
- Generated migration 0009 offline for the additive event/content foreign keys and indexes.

## 4. Files changed

- `shared/schema.ts` — nullable organization associations, indexes, and strict create/update input
  schemas.
- `migrations/0009_m1_6_7_organization_integrations.sql`,
  `migrations/meta/0009_snapshot.json`, `migrations/meta/_journal.json` — additive offline
  migration and Drizzle metadata.
- `server/organization-integration-routes.ts` — authenticated, validated organization APIs and
  bounded list projections.
- `server/opportunity-storage.ts` — transaction-scoped permission/scope checks, author checks,
  moderation resets, public organization attribution, and audit events.
- `server/routes.ts` — router registration, public attribution projections, and individual-only
  generic event/content creation.
- `server/organization-integration.test.ts` — route authorization, role, organization isolation,
  URL validation, authorship, moderation, publication, and archive coverage.
- `package.json` — includes organization integration tests in the configured suite.
- `client/src/components/organization-contributions-panel.tsx`,
  `client/src/pages/organization-profile.tsx` — contribution management interface.
- `client/src/pages/create-event.tsx`, `client/src/pages/create-content.tsx` — organization event
  and author-owned content create/edit flows.
- `client/src/lib/safe-url.ts`, `client/src/lib/safe-url.test.ts` — render-time HTTPS link guard and
  focused tests.
- `client/src/pages/events.tsx`, `client/src/pages/event-detail.tsx`,
  `client/src/pages/content.tsx`, `client/src/pages/content-detail.tsx` — public organization
  attribution display.
- `client/src/lib/route-access.ts` — authenticated access to the shared contribution forms; API
  authorization remains authoritative.

## 5. Data model and migration impact

Added nullable `organization_id` foreign keys to `events` and `content`, using `ON DELETE SET NULL`
to preserve existing resources if an organization is removed. Added indexes on
`(organization_id, created_at)` for scoped lists. Existing event, content, organizer, author, and
moderation columns are unchanged.

Migration `0009_m1_6_7_organization_integrations.sql` adds only these columns, foreign keys, and
indexes. Offline generation succeeded, and a second offline generation reported no schema changes.
The migration remains unapplied.

## 6. API behavior

- `GET /api/employer/organizations/:organizationId/events` returns up to 50 organization events to
  members with `organization.events.manage`.
- `POST`, `PATCH`, and `DELETE /api/employer/organizations/:organizationId/events[/:eventId]`
  create, update, and archive events. Create/update accepts only event fields, preserves the
  individual organizer, and resets edited events to pending moderation. Archive marks the event
  inactive rather than deleting it.
- `GET /api/employer/organizations/:organizationId/content` returns up to 50 records authored by
  the requesting member and only to members with `organization.content.manage`.
- `POST`, `PATCH`, and `DELETE /api/employer/organizations/:organizationId/content[/:contentId]`
  create, edit, and unpublish content. The author identity is server-bound; only the author may
  edit or change publication, and edits return content to pending/unpublished state.
- `PATCH /api/employer/organizations/:organizationId/content/:contentId/publication` publishes only
  approved content authored by the authenticated user; unpublishing remains available to that
  author.
- Existing public `/api/events` and `/api/content` routes provide only opt-in public organization
  names and omit raw organization IDs. Existing individual creation routes force organization
  association to null.

Invalid input returns the established 400 response; missing, inaccessible, or cross-organization
resources return non-enumerating 404 responses; unexpected failures return explicit 500 responses.

## 7. Authorization

- Authorization uses the centralized `organization.events.manage` and
  `organization.content.manage` permission mappings. Owners, administrators, event managers, and
  content managers receive only their mapped access; legacy employer/recruiter roles receive no
  event/content permissions.
- Every scoped storage operation rechecks the authenticated user, active membership, required
  permission, organization, and resource organization. Client-side route access is not treated as
  authorization.
- Content edit/publication/unpublication additionally requires individual authorship. Event
  organization managers do not gain organizer identity or moderation authority.
- Generic event/content creation is kept individual-only and overwrites organization and moderation
  fields with server-controlled values.

## 8. Privacy and audit controls

- Event/content lists are organization-scoped; content lists and mutations are further limited to
  the authenticated author.
- Public responses omit the organization database ID and disclose the organization name only when
  the public profile is enabled. No memberships, invitations, audit records, candidate applications,
  or internal recruitment notes are included.
- Event creation/update/archive and content creation/update/publication changes are audited with
  actor, organization, resource ID, and state/field metadata. Denied organization permissions use
  the existing organization-access denial audit behavior; author and moderation denials record
  reason codes without content bodies or candidate data.
- Candidate application snapshots and recruitment storage behavior are not modified by event or
  content integration.

## 9. Frontend behavior

- Members with the relevant centralized permissions see the organization contribution panel and
  bounded event/content lists; separate event and content errors are displayed.
- Authorized event managers can create/edit/archive organization events. Editing displays that the
  event returns to moderation.
- Content managers see only their own authored organization content, can edit/unpublish it, and can
  publish only when platform status is approved. The form distinguishes submission for moderation
  from publication.
- Public event/content views can display opted-in organization attribution.
- No browser-based visual, interaction, responsive, keyboard, or screen-reader QA was performed;
  no browser verification is claimed.

## 10. Tests and exact results

- Focused organization integration tests:
  `npx tsx --test server/organization-integration.test.ts client/src/lib/safe-url.test.ts`
  — **5 passed, 0 failed**.
- Complete configured suite (`npm test`) — **55 passed, 0 failed**.
- Coverage includes authorized event creation/edit/archive, revoked/inactive/unsupported and
  unrelated-role denial, cross-organization event and content IDs, author-only content listing and
  editing, blocked publication before approval, approved publication, organizer/author preservation,
  moderation reset, mass-assignment rejection, unsafe URL rejection, and render-time rejection of
  unsafe schemes.
- Tests use in-memory storage adapters. PostgreSQL transactions, foreign keys, indexes, lock behavior,
  and persisted audit events remain unverified.

## 11. Build, typecheck, lint, and migration checks

- `npm run check` — **passed**.
- `npm run build` — **passed**. Vite emitted the existing large-client-chunk warning (1,041.59 kB
  minified); client and server bundles completed.
- No lint script is configured in `package.json`.
- `env -u DATABASE_URL npm run db:generate` — generated migration 0009 offline; a subsequent run
  reported **No schema changes**.
- `git diff --check` — **passed**.

## 12. Browser verification

No browser automation or interactive browser QA was available. No visual, responsive, keyboard, or
screen-reader verification is claimed. Build and API tests do not substitute for browser
verification.

## 13. Remaining limitations

- Implementation is complete but independent review and explicit acceptance are pending.
- PostgreSQL-backed behavior and audit persistence have not been tested; migration 0009 is
  unapplied.
- Browser UI/accessibility verification remains outstanding.
- Organization event/content lists show a maximum of 50 newest records and report when more exist;
  no further history pagination is implemented.
- Existing upload controls in shared forms use the pre-existing data-URL behavior; this subphase
  adds no upload storage or document infrastructure.
- Existing M1.6.1–M1.6.6 independent-review, database, and browser follow-ups remain open. The
  production build continues to warn about the large client bundle.
- Independent review follow-up **F-02** remains open and is intentionally not fixed in this
  checkpoint: event/content managers who lack profile, membership, and recruitment-management
  permissions have no employer-dashboard navigation entry to the organization contribution panel.
  The panel exists on the organization profile page, but the dashboard currently renders its
  organization management links only for profile/member/opportunity permissions. This is a
  discoverability/navigation gap, not an authorization substitute; server-side permission checks
  remain authoritative. Relevant paths are `client/src/pages/employer-dashboard.tsx`,
  `client/src/pages/organization-profile.tsx`, and
  `client/src/components/organization-contributions-panel.tsx`.

## 14. Database and deployment change-control confirmation

Migration 0009 was generated and inspected offline and remains unapplied. No database was accessed
or written; no external database writes, migration applications, deployments, commits, or pushes
occurred.
