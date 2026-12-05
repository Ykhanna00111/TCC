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
- Independent review follow-ups remain open and are intentionally not fixed in this checkpoint:
  **F-01** the invitation-list API wraps the storage `{ invitations, hasMore }` result in another
  `{ invitations }` envelope while the frontend expects `{ invitations: Invitation[], hasMore }`,
  causing the invitation list response contract to mismatch; **F-03** automatic expiry audit
  records use the original inviter as `actorUserId`, attributing a system-triggered state change
  to a human actor. Relevant paths are `server/organization-membership-routes.ts`,
  `server/organization-membership-storage.ts`, and `client/src/pages/organization-members.tsx`.
- Acceptance currently requires a pre-existing account with the invited email; account creation
  and invitation acceptance are separate user journeys.
- Listings are bounded to 100 and indicate when more records exist, but pagination controls are
  not implemented.
- Independent review and explicit acceptance are still required. Visual/browser QA and the M1.6.8
  security regression gate remain outstanding.

## 14. Change-control confirmation

No database writes, external database access, migration applications, deployments, commits, or
pushes occurred. The migration was generated and reviewed offline only. Existing uncommitted M1.6.1
and M1.6.2 changes were preserved.
