# M1.6.3 — Membership Roles, Invitations and Ownership Safeguards

## 1. Objective

Add centralized organization roles, membership administration, secure invitation lifecycle, and
safe ownership transfer while preserving legacy `owner` and `employer` memberships and the
existing `active` / `revoked` membership statuses.

## 2. Existing implementation inspected

- The canonical `organizations` and `organization_memberships` tables were already used by
  employer opportunity/application storage.
- M1.6.1 had a centralized permission map with legacy `owner` and `employer` roles; M1.6.2 added
  owner profile editing and member profile reads.
- Membership creation was limited to the organization creator; no list, role-change, revocation,
  invitation, or ownership-transfer APIs existed.
- Existing audit events are stored in `opportunity_audit_events`.
- Existing email delivery uses Resend; authentication rate-limit persistence uses PostgreSQL.
- Organization opportunity, application, profile, and frontend routes were inspected for role
  compatibility and unauthorized control visibility.

## 3. Changes made

- Extended the centralized permission policy for `administrator`, `recruiter`, `event_manager`,
  `content_manager`, and `member`; retained `employer` as the legacy recruitment role.
- Added centralized membership-management, assignable-role, and ownership-transfer policy
  helpers. Owners retain all organization permissions. Administrators receive all organization
  permissions except ownership transfer. Recruiters and legacy employers have recruitment
  permissions; event/content managers receive only their corresponding management permission;
  members receive no management permissions.
- Added role changes, revocation, invitation creation/listing/reissue/revocation, acceptance,
  decline, expiry, and owner-initiated ownership transfer.
- New invitation tokens are generated from 32 random bytes, hashed with SHA-256 at rest, and
  delivered only in an email link fragment. The fragment is removed from browser history and the
  token is submitted in a request body. Invitation-create/reissue API responses do not include
  the token or invited email.
- Invitations are bound to a normalized email, expire after seven days, and become single-use
  through transactional membership creation and invitation-state transition. Reissue supersedes
  the old pending token. Failed delivery revokes the newly created token.
- Membership changes and invitation operations lock the organization row and run with audit
  updates inside database transactions. Owner changes cannot demote/revoke the last active owner;
  only an active owner can transfer ownership to another active member. The previous owner becomes
  an administrator. The organization creator relationship is unchanged.
- Added authenticated organization member/invitation UI and invitation acceptance/decline UI.
  Opportunity controls and organization selectors are permission-aware; API/storage authorization
  remains authoritative.

## 4. Files changed

- `shared/schema.ts` — supported role constraints, invitation table, and strict request schemas.
- `server/organization-permissions.ts` — centralized role/permission and membership-management
  policy.
- `server/organization-membership-storage.ts` — transactional membership, invitation, owner
  transfer, and audit operations.
- `server/organization-membership-routes.ts` — authenticated APIs, input checks, rate limits,
  non-enumerating responses, and token handling.
- `server/organization-membership.test.ts` — route/policy-adapter workflow tests.
- `server/organization-permissions.test.ts` — role and ownership policy tests.
- `server/email.ts`, `server/platform.ts` — safe invitation email delivery and required
  `PUBLIC_APP_URL` configuration.
- `server/otp.ts` — scoped invitation rate-limit policy.
- `server/routes.ts` — API router registration.
- `server/opportunity-storage.ts` — all supported active members can list/read member profiles;
  organization listings include permission projections.
- `server/organization-profile-routes.ts` — safe member-management/ownership capability flags.
- `server/organization-profile.test.ts` — legacy employer denial and administrator profile access.
- `client/src/pages/organization-members.tsx` — member, role, invitation, revocation, and
  ownership-transfer interface.
- `client/src/pages/organization-invitation-acceptance.tsx` — sign-in-bound acceptance/decline.
- `client/src/pages/employer-dashboard.tsx`, `client/src/pages/opportunity-editor.tsx` — controls
  filtered by server-returned permissions.
- `client/src/App.tsx`, `client/src/lib/route-access.ts` — authenticated routes.
- `package.json` — membership test registration.
- `migrations/0006_m1_6_3_membership_and_invitations.sql` — generated additive migration.
- `migrations/meta/0006_snapshot.json`, `migrations/meta/_journal.json` — generated snapshot and
  migration journal entry.

## 5. Data model and migration impact

The membership role constraint now allows `owner`, `administrator`, `recruiter`, `event_manager`,
`content_manager`, `member`, and legacy `employer`. Existing `owner` and `employer` rows are
preserved. The membership status constraint remains unchanged (`active`, `revoked`).

Added `organization_invitations`, with organization and inviter foreign keys, normalized email,
assigned non-owner role, unique 64-character token hash, lifecycle status, expiry, response time,
and timestamps. A partial unique index prevents multiple pending invitations for one
organization/email; additional indexes support organization/status, expiry, and token lookup.
Invitation statuses are `pending`, `accepted`, `declined`, `expired`, `revoked`, and `superseded`.

`npm run db:generate` generated the migration offline. The reviewed SQL creates the invitation
table and indexes, replaces only the membership role check constraint while preserving both
legacy values, and does not change membership status constraints or organization data. A second
generation check reported **No schema changes**. The migration and generated snapshot remain
unapplied.

## 6. API behavior

- `GET /api/employer/organizations/:organizationId/members`
- `PATCH /api/employer/organizations/:organizationId/members/:membershipId`
- `DELETE /api/employer/organizations/:organizationId/members/:membershipId`
- `POST /api/employer/organizations/:organizationId/ownership-transfer`
- `GET /api/employer/organizations/:organizationId/invitations`
- `POST /api/employer/organizations/:organizationId/invitations`
- `POST /api/employer/organizations/:organizationId/invitations/:invitationId/reissue`
- `DELETE /api/employer/organizations/:organizationId/invitations/:invitationId`
- `POST /api/organization-invitations/accept`
- `POST /api/organization-invitations/decline`

Management endpoints return a non-enumerating not-found response for inaccessible organizations,
members, and invitations. Role/email/token payloads are strict and reject unknown fields.
Membership and invitation listings are capped at 100 and expose a `hasMore` indicator. Invitation
create/reissue returns only ID, role, lifecycle status, and timestamps; delivery failure returns a
service error and invalidates the new token.

The API requires an existing authenticated account whose normalized email matches the invitation.
Invitation delivery requires configured `RESEND_API_KEY` and `PUBLIC_APP_URL`; production links
must use HTTPS. No request-derived Host value is used to construct email links.

## 7. Authorization

| Role | Permissions |
|---|---|
| `owner` | All defined organization permissions, including ownership transfer |
| `administrator` | All defined organization permissions except ownership transfer |
| `recruiter` | Opportunity management and application read/manage |
| legacy `employer` | Same limited recruitment permissions as `recruiter` |
| `event_manager` | Organization event management |
| `content_manager` | Organization content management |
| `member` | No organization management permissions |

Storage operations repeat permission checks inside the transaction. Only owners/admins can
manage membership; administrators cannot assign administrator/owner roles or manage owner/admin
memberships. An owner cannot change/revoke their own membership through the member endpoint.
Ownership transfer is a separate owner-only transaction to an already active member. Creator
identity, audit history, and candidate access are not changed by role/ownership operations.

Organization role checks continue to gate opportunity/application reads and writes. Legacy
employers retain recruitment functionality, while non-recruitment roles do not receive
opportunity controls.

## 8. Privacy and audit controls

- Raw invitation tokens are never persisted or returned in API responses. The email link carries
  the token only in a URL fragment, which is not sent in HTTP requests or access-log paths.
- Membership audit events record membership IDs and role/status transitions, not email or
  profile details. Invitation events record invitation IDs and role/status, not email or token.
- Errors log exception names only. Existing request logging records method/path/status/duration;
  it does not log request bodies. Candidate information is not included in membership APIs.
- Denied member, role, ownership, and invitation operations use the existing organization access
  denied audit event. Invitation acceptance checks email binding and produces a generic response
  on invalid/mismatched tokens.
- Invitation mutations are rate limited using the existing database-backed authentication
  rate-limit table.
- The invitation-list API returns the storage contract directly as
  `{ invitations: Invitation[], hasMore: boolean }`; the frontend validates this JSON shape before
  rendering it.

## 9. Frontend behavior

- The employer workspace shows profile/member/recruitment controls based on server-returned
  permissions.
- The member screen provides authorized role changes/revocation, invitation create/reissue/revoke,
  recent lifecycle state, and owner transfer. Members without management permission receive a
  read-only access explanation and no functional management controls.
- The invitation acceptance page requires sign-in; users must reopen the email after sign-in.
  It does not display the token, removes the fragment from browser history, and requires a
  deliberate accept/decline action.
- Opportunity editing filters to recruitment-authorized organizations and reports inaccessible
  opportunities without exposing resource existence.

## 10. Tests and exact results

- Focused organization policy, membership, and profile tests: **17 passed, 0 failed**.
- Full configured suite (`npm test`): **41 passed, 0 failed**.
- Coverage includes legacy/new role mappings, owner/admin assignment limits, self-promotion
  denial, member listing denial, cross-organization denial, role change/revocation, owner
  transfer, concurrent owner-removal attempts in the in-memory route adapter, email normalization,
  email mismatch, token omission/hash, replay, reissue invalidation, decline, expiry, delivery
  failure, and M1.6.1 opportunity/profile regressions.
- These tests use in-memory route/storage adapters. They do **not** establish PostgreSQL
  transaction, row-lock, unique-index, audit persistence, or concurrent-request behavior.

## 11. Typecheck, lint, and build

- `npm run check`: **passed**.
- `npm run build`: **passed**; Vite reports the existing large-chunk warning (client bundle about
  999 kB).
- `npm run lint`: not run because no lint script is configured in `package.json`.
- `npm run db:generate`: generated migration successfully offline; subsequent run confirmed no
  schema drift.
- `git diff --check`: **passed**.

## 12. Browser verification

No browser automation/client tool was available in this environment. No visual or interactive
browser QA is claimed; responsive, keyboard, and screen-reader testing remain outstanding.

## 13. Remaining limitations

- Database-backed validation is unavailable. Migration integrity against a live PostgreSQL
  catalog, row-lock behavior, uniqueness/race handling, and persisted audit events remain
  unverified.
- Invitation email delivery was tested through an injected sender only; production Resend delivery
  and deployment configuration for `PUBLIC_APP_URL` remain unverified.
- Invitation expiry is materialized when an invitation is listed or acted upon; no separate
  background invitation-expiry worker was added.
- F-01 and F-03 corrections were accepted at code level in independent review; see sections 15
  and 16. PostgreSQL, persistence/concurrency, and browser/accessibility verification remain
  follow-ups and do not constitute M1.6.3 phase acceptance.
- Acceptance currently requires a pre-existing account with the invited email; account creation
  and invitation acceptance are separate user journeys.
- Listings are bounded to 100 and indicate when more records exist, but pagination controls are
  not implemented.
- Broader independent review and explicit acceptance of M1.6.3 are still required. F-01 and F-03
  code-level acceptance does not accept this subphase. Visual/browser QA and the M1.6.8 security
  regression gate remain outstanding.

## 14. Change-control confirmation

No database writes, external database access, migration applications, deployments, commits, or
pushes occurred. The migration was generated and reviewed offline only. Existing uncommitted M1.6.1
and M1.6.2 changes were preserved.

## 15. F-01 invitation-list response correction

### Finding and root cause

The independent review found that `listInvitations` in storage returns
`{ invitations: Invitation[], hasMore: boolean }`, but the GET route wrapped that object as
`{ invitations: { invitations: Invitation[], hasMore: boolean } }`. The members page expected the
flat shape and read `.invitations.length`, `.invitations.map`, and `.hasMore`; therefore the
response could not render the invitation list and did not expose pagination correctly.

Before:

```json
{
  "invitations": {
    "invitations": [{ "id": "invitation-id", "email": "invitee@example.test" }],
    "hasMore": false
  }
}
```

After:

```json
{
  "invitations": [{ "id": "invitation-id", "email": "invitee@example.test" }],
  "hasMore": false
}
```

### Files corrected

- `server/organization-membership-routes.ts` — serialize the authorized storage result directly.
- `client/src/pages/organization-members.tsx` — consume validated flat JSON through the response
  parser; existing loading, error, empty-list, and pagination UI remains in place.
- `client/src/lib/organization-invitation-response.ts` — validate the top-level response,
  invitation fields, and `hasMore` at runtime; reject nested or unexpected payload shapes.
- `server/organization-membership.test.ts` — add real Express/HTTP serialization regression cases.
- `client/src/lib/organization-invitation-response.test.ts` — cover populated, empty, and
  previously nested responses, including the collection operations used by rendering.
- `package.json` — register the client contract test in the configured suite.
- `docs/roadmap/M1_6_3_MEMBERSHIP_AND_INVITATIONS_REPORT.md` and
  `docs/roadmap/CYBERCONNECT_MASTER_PROGRESS_TRACKER.md` — record the finding, correction,
  verification, and remaining status.

### Tests and verification

- Focused command:
  `npx tsx --test server/organization-membership.test.ts server/organization-permissions.test.ts client/src/lib/organization-invitation-response.test.ts`
  — **20 passed, 0 failed**.
- Route tests cover populated and empty lists, exact top-level keys, the 100-item limit and
  `hasMore` behavior, unauthenticated access, an authenticated member without invitation
  permissions, and a cross-organization ID.
- The populated route test confirms internal token-hash data is not serialized. Client tests
  exercise the parsed invitation collection in the same `.length`/`.map` pattern used by the page
  and verify the prior nested shape is rejected into the query error state.
- `npm test` — **62 passed, 0 failed**.
- `npm run check` — passed.
- `npm run build` — passed; Vite reports the existing large-client-chunk warning.
- `git diff --check` — passed.

### Security, compatibility, and remaining limitations

The route still requires authentication and server-side invitation-list authorization; inaccessible
organizations continue to return the same non-enumerating 404 response. Cross-organization reads
remain denied. The storage limit and `hasMore` semantics are preserved, and raw tokens/token hashes
are not exposed. No schema or migration changes were made.

The tests use in-memory route/storage adapters and do not validate PostgreSQL behavior. No browser
end-to-end, visual, or accessibility test was run. F-02 (event/content dashboard discoverability)
has since been corrected and documented in the M1.6.7 report. F-01 is **accepted at code level**
following independent review. PostgreSQL-backed storage/pagination behavior and browser/accessibility
verification remain follow-ups. M1.6.3 remains **Implementation complete — pending broader
independent acceptance**; F-01's code-level acceptance does not constitute M1.6.3, M1, or M1.6
acceptance.

## 16. F-03 truthful automatic invitation-expiry attribution

### Finding and root cause

F-03 found that automatically expired invitations were audited as if the original inviter had
performed the expiry. The batch expiry helper used `invitedBy` as `actorUserId`; individual lazy
expiry branches used either the inviter or the authenticated person who happened to trigger the
operation. Neither attribution was truthful: expiry is a system state transition, not an action by
the inviter or by a human who happens to list, reissue, revoke, accept, or decline an already
expired invitation.

No separate invitation-expiry scheduler/background worker exists. Expiry is lazily materialized
when invitations are listed or invitation operations run.

### Implementation

- `shared/schema.ts` — added `actorType` (`user` or `system`) to the existing audit table, retained
  the user foreign key as nullable for system events, and added a check constraint requiring
  `user` events to have a user ID and `system` events to have none.
- `migrations/0010_m1_6_3_system_invitation_expiry_audit.sql`,
  `migrations/meta/0010_snapshot.json`, and `migrations/meta/_journal.json` — generated the
  additive, unapplied schema change. Existing records receive the `user` default; existing audit
  history is retained.
- `server/organization-audit.ts` — centralized explicit human and fixed-purpose system expiry
  audit writes. System expiry events cannot accept a caller-supplied actor or arbitrary action.
- `server/organization-invitation-expiry.ts` — consolidated batch and single-invitation expiry
  mutations plus pending-only acceptance and manual-revocation transitions. Expiry requires pending
  status, expiry cutoff, and organization scope; acceptance and manual revocation additionally
  require `expiresAt > transitionAt`. Events are emitted only for rows actually updated.
- `server/organization-membership-storage.ts` — routes all expiry paths through the shared helper.
  The paths are invitation listing, create/reissue cleanup, direct reissue expiry, direct revoke
  expiry, acceptance expiry, and decline expiry. Acceptance rechecks the cutoff immediately before
  its conditional transition; if acceptance or revocation loses the cutoff, the same transaction
  attempts the normal system-expiry transition. A normal human revocation remains a human event.
- `server/opportunity-storage.ts` — uses the shared human audit writer so existing user-attributed
  audit events explicitly continue to use `actorType: "user"`.
- `server/organization-invitation-expiry.test.ts`, `server/organization-membership.test.ts`, and
  `package.json` — added route and production-helper adapter tests for actor input handling,
  system attribution, idempotency, tenant scoping, audit-insert rollback, competing expiry,
  acceptance and revocation transitions, migration integrity, minimal audit details, and manual
  human revocation attribution. The adapter evaluates the compiled Drizzle `expires_at >` predicate.

Route input behavior is intentionally distinct by endpoint: invitation creation validates a
strict schema and returns 400 for unknown `actorType` or `actorUserId`; accept/decline use strict
token schemas and return their generic non-enumerating 404 for extra actor fields; reissue and
DELETE-revoke do not consume request bodies, so actor fields in those bodies are ignored. In every
case the route passes `req.authUser.id` to storage, and tests verify create, reissue, and manual
revoke use that authenticated ID. System actor creation is confined to the internal fixed-action
expiry writer. The original inviter remains invitation metadata, but is never the expiry actor.
Audit details contain only the invitation ID; they do not include email, token/hash, candidate data,
or other personal data.

Example system expiry audit:

```json
{
  "actorType": "system",
  "actorUserId": null,
  "organizationId": "organization-id",
  "action": "organization_invitation_expired",
  "details": { "invitationId": "invitation-id" }
}
```

Example human revocation audit:

```json
{
  "actorType": "user",
  "actorUserId": "authenticated-manager-id",
  "organizationId": "organization-id",
  "action": "organization_invitation_revoked",
  "details": { "invitationId": "invitation-id" }
}
```

### Tests and verification

- Focused command:
  `npx tsx --test server/organization-invitation-expiry.test.ts server/organization-membership.test.ts server/organization-permissions.test.ts`
  — **31 passed, 0 failed** after F03-05.
- Tests cover API rejection/ignored-body semantics, authenticated human actors, system expiry
  attribution/privacy, repeated and concurrent batch expiry, races against production acceptance
  and manual-revocation transition helpers, acceptance/revocation immediately before and at/after
  expiry, organization isolation, migration SQL/snapshot assertions, and rollback behavior when
  audit insertion fails inside a transaction adapter.
- `npm test` — **88 passed, 0 failed** after F03-05.
- `npm run check` — passed.
- `npm run build` — passed; Vite reported the existing large-chunk warning (client bundle about
  1,035 kB).
- `git diff --check` — passed.
- `env -u DATABASE_URL npm run db:generate` generated migration 0010 offline. It was not applied;
  a repeat reported **No schema changes**. No database was accessed or written.

### F03-05 expiry boundary correction

The independent F03-05 finding identified a time-of-check/time-of-use gap: acceptance and manual
revocation checked `expiresAt` in storage, then updated invitations using only ID, organization,
and pending status. Both production transition helpers now include a strict `expiresAt > now`
predicate in the conditional update. Equality is expired (`expiresAt <= now`), consistent with the
existing expiry transition.

Acceptance takes a fresh transition timestamp after its other validation and checks expiry again
immediately before the update. If acceptance or revocation does not update a row, the helper invokes
the organization-scoped, pending-only expiry helper using the same cutoff. Thus an already-expired
pending invitation can become expired and emit one system audit, while a non-expiry failure creates
no acceptance or human revocation event. Manual revocation returns a distinct expired result to
storage; a successful revocation remains attributed to the authenticated user. State changes and
audit inserts remain within the caller's transaction.

Tests now exercise the compiled Drizzle `expires_at >` and `expires_at <=` predicates, including
acceptance/revocation just before expiry, post-cutoff rejection, and races against expiry for an
already-expired invitation. The race assertions require final `expired` status and exactly one
system expiry event, never an accepted or revoked result. These are query-construction and
in-memory adapter tests, not PostgreSQL concurrency tests.

F-03, including the F03-05 expiry-boundary correction, is **accepted at code level** following
independent review. This is correction-level acceptance only; it does not accept M1.6.3.

### Limitations and status

The SQL predicates and concurrency transitions were exercised through a Drizzle PostgreSQL-dialect
query-construction adapter with an in-memory transactional/concurrency model, not a live PostgreSQL
server. Concurrent tests model competing conditional transitions but do not prove database-level
concurrency or row-lock behavior. The cutoff is an application-supplied transition timestamp; no
database-clock concurrency behavior was verified. The rollback test proves the helper propagates
audit-insert errors and the test transaction adapter restores state; it does not prove PostgreSQL rollback.
Persisted audit values and migration application remain unverified. There is no background
invitation-expiry worker; lazy expiry remains the existing behavior. PostgreSQL persistence,
transaction rollback, row-locking and concurrency, migration application/state, and browser/
accessibility behavior remain follow-ups. M1.6.3 remains **Implementation complete — pending broader
independent acceptance**; M1 and M1.6 remain unaccepted.
