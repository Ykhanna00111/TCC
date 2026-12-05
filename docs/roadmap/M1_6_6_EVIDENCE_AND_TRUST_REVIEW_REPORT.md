# M1.6.6 — Evidence Submission and Trust Review Foundations

## 1. Objective

Establish a privacy-conscious, auditable organization evidence lifecycle that separates
organization member submission from platform review, limits review authority to platform
administrators, supports rejection and resubmission, and reports the actual review state publicly.
No document-upload infrastructure or paid verification was introduced.

## 2. Existing implementation inspected

- The organization row already carried a default `unverified` evidence state, but had no evidence
  submission records, expiry, or review lifecycle.
- The centralized organization permission policy defined `organization.evidence.submit`; owners and
  administrators receive it, while legacy employers and recruitment/event/content/member roles do
  not.
- The existing platform administrator middleware and `opportunity_audit_events` table provide the
  platform-level review authorization and audit mechanisms.
- Public organization pages and the directory already use explicit organization/opportunity
  projections and display evidence status without inferring verification from profile data.
- Existing profile update validation excludes evidence status and other review-controlled fields.

## 3. Changes made

- Added evidence types and lifecycle schemas for submission and review, including strict object
  validation, bounded metadata, HTTPS-only reference URLs, and required explanations for rejection
  and requests for more information.
- Added a server-side evidence API and storage operations for organization-scoped history,
  submission, a bounded platform review queue, and review decisions.
- Serialized submission/review operations on the organization row. Only one submission per
  organization may be in `submitted` or `under_review`; rejected, expired, and
  `more_information_requested` records can be superseded by a new submission.
- Enforced valid review transitions, future expiry on submission, expiry before an `expired`
  decision, and non-expired evidence before verification.
- Restricted review to platform administrators and denied review when the reviewer has any
  membership record for the organization, including revoked memberships.
- Added a separately rate-limited submission endpoint and bounds on history/queue pagination.
- Added an organization evidence form/history panel and an administrator review queue. Updated
  organization/opportunity status labels and Trust and Safety copy to distinguish submission,
  review, expiry, and verification.
- Public profile and opportunity projections calculate an expired state when a previously
  verified organization’s evidence expiry has passed.
- Generated migration `0008_m1_6_6_organization_evidence.sql` offline. It adds the evidence table,
  indexes, foreign keys, lifecycle constraints, an organization evidence-expiry column, and
  widens the existing evidence-status column to fit the longer lifecycle state.

## 4. Files changed

- `shared/schema.ts` — evidence metadata, lifecycle states, validation schemas, and organization
  evidence expiry.
- `migrations/0008_m1_6_6_organization_evidence.sql`,
  `migrations/meta/0008_snapshot.json`, `migrations/meta/_journal.json` — generated additive
  migration and Drizzle snapshot/journal.
- `server/organization-evidence-routes.ts` — authenticated organization and administrator API
  routes, input validation, status handling, and rate limiting.
- `server/opportunity-storage.ts` — transaction-backed permission checks, state transitions,
  audit events, bounded evidence queries, and effective public evidence state.
- `server/otp.ts` — evidence submission rate-limit policy.
- `server/routes.ts` — route registration.
- `server/organization-profile-routes.ts` — returns the centralized evidence-submission permission.
- `server/opportunity-routes.ts`, `server/organization-public-routes.ts` — evidence-state typing for
  public opportunity and organization projections.
- `server/organization-evidence.test.ts`, `server/organization-profile.test.ts`,
  `server/organization-permissions.test.ts` — evidence API, schema, policy, and profile-permission
  tests.
- `client/src/components/organization-evidence-panel.tsx`,
  `client/src/pages/admin-organization-evidence.tsx` — organization submission/history and
  administrator review interfaces.
- `client/src/pages/organization-profile.tsx`, `client/src/pages/employer-dashboard.tsx`,
  `client/src/pages/opportunities.tsx`, `client/src/pages/opportunity-detail.tsx`,
  `client/src/pages/trust-and-safety.tsx` — authorized entry points, accurate status labels, and
  trust disclosures.
- `client/src/App.tsx`, `client/src/lib/route-access.ts`,
  `client/src/pages/admin-dashboard.tsx` — protected review route and administration navigation.
- `package.json` — includes the evidence tests in the configured suite.
- `docs/roadmap/M1_6_6_EVIDENCE_AND_TRUST_REVIEW_REPORT.md` and
  `docs/roadmap/CYBERCONNECT_MASTER_PROGRESS_TRACKER.md` — implementation evidence and phase
  status.

## 5. Data model and migration impact

The new `organization_evidence_submissions` table stores organization ID, submitter ID, evidence
type, issuer, optional reference code and URL, optional expiry, lifecycle status, reviewer ID,
review note, and submission/review timestamps. It has organization/status indexes, foreign keys,
type/status constraints, and a partial unique index allowing only one `submitted` or
`under_review` submission per organization.

The existing organization evidence-status constraint now supports `unverified`, `submitted`,
`under_review`, `more_information_requested`, `verified`, `rejected`, and `expired`; its column is
widened to 32 characters. `evidence_expires_at` records the expiry associated with a verified
decision.

These schema additions are required to persist the evidence lifecycle and expiry. No membership
role/status constraints or existing organization/membership records were changed. Drizzle
generation confirmed no additional schema drift after generating the migration. Migration 0008
is unapplied.

## 6. API behavior

- `GET /api/employer/organizations/:organizationId/evidence` returns at most the 50 newest
  submissions and a `hasMore` indicator to a member with `organization.evidence.submit`.
- `POST /api/employer/organizations/:organizationId/evidence` validates the evidence type, issuer,
  optional code/URL/expiry, applies the submission rate limit, and creates a `submitted` record.
  Active reviews conflict with 409; past expiry and non-public HTTPS references are rejected.
- `GET /api/admin/organization-evidence` returns a status-filterable queue with page size at most
  50 and page at most 100. No unbounded count or all-record query is used.
- `PATCH /api/admin/organization-evidence/:evidenceId/review` accepts only supported review
  transitions. Rejection and information requests require a brief note; verification and expiry
  decisions are checked against the evidence expiry.

Inaccessible organizations, missing evidence, and attempted review by an organization member use
non-enumerating 404 responses. Invalid inputs return 400, invalid transitions return 409, and
service failures are surfaced using the existing JSON error conventions.

## 7. Authorization

- Organization reads/submissions resolve the authenticated user and require an active membership
  with `organization.evidence.submit`; unsupported, missing, and revoked memberships fail closed.
- Permission mapping remains centralized. Legacy owner and administrator roles may submit;
  legacy employer/recruiter and other operational roles do not receive this permission.
- Platform review routes require the platform `admin` role server-side. Organization members,
  including revoked members, cannot review that organization’s submissions.
- Organization ID and evidence ID are validated. Storage operations re-check permissions and
  scope in transactions; client route guards are not relied upon for enforcement.
- Evidence status is not a profile-editable field. Public projections disclose only the current
  status, not submission references, membership, reviewer notes, or audit history.

## 8. Privacy and audit controls

- Submission and review are separate actions; submission never sets `verified`.
- No document upload, identity document, password, session secret, OTP, or invitation token is
  accepted or stored by this workflow.
- Evidence references require HTTPS, reject embedded credentials, and server-side validation
  rejects local/private IP literals and local/internal hostnames. The server does not fetch
  submitted URLs.
- Audit events cover submission, supersession, review decisions, denied organization access, and
  attempted review by an organization member. Audit payloads contain IDs, evidence type, state
  transitions, permission, or denial reason only; they exclude issuer, reference code/URL, review
  notes, and candidate personal data.
- Organization members with permission and platform administrators can view restricted evidence
  metadata. Public pages expose only the evidence lifecycle status and never the evidence record.
- Candidate application snapshots and internal notes are not queried or modified by this workflow.

## 9. Frontend behavior

- Authorized organization owners/administrators can submit evidence and view up to 50 recent
  submissions, including review outcome/notes. Submission, loading, error, and empty states are
  represented.
- Platform administrators have a protected review queue with status filters, bounded pagination,
  reference metadata, transition-appropriate actions, and review notes.
- Non-admin users cannot enter the review route through frontend route access, and backend
  authorization independently rejects them.
- Employer dashboards, opportunity cards, organization pages, and Trust and Safety text now
  distinguish the current evidence status from publication/moderation.
- No browser-based visual, interaction, responsive, keyboard, or screen-reader QA was available;
  no browser verification is claimed.

## 10. Tests and exact results

- Focused evidence/profile tests:
  `npx tsx --test server/organization-evidence.test.ts server/organization-profile.test.ts` —
  **9 passed, 0 failed**.
- Complete configured suite (`npm test`) — **50 passed, 0 failed**.
- Coverage includes safe/unsafe evidence URLs and metadata, owner/admin evidence permission,
  employer/revoked/cross-organization denial, non-enumerating organization access, admin-only
  review, organization-member reviewer denial, authorized review, bounded queue filters and
  pagination, expiry handling, profile review-field protection, and existing organization,
  opportunity, professional-profile, and security regressions.
- API tests use in-memory storage adapters. PostgreSQL transactions, row locks, constraints,
  indexes, query behavior, persistent rate limits, and database-backed audit behavior remain
  unverified; the tests do not establish database correctness.

## 11. Build, typecheck, lint, and migration checks

- `npm run check` — **passed**.
- `npm run build` — **passed**. Vite emitted the existing large-client-chunk warning (approximately
  1,029 kB); client and server bundles completed.
- `npm run lint` — no lint script is configured in `package.json`.
- `env -u DATABASE_URL npm run db:generate` — generated migration 0008 offline; a subsequent run
  reported **No schema changes**.
- `git diff --check` — **passed**.

## 12. Browser verification

No browser automation or interactive browser QA was available. No visual, responsive, keyboard,
or screen-reader verification is claimed. Build and API tests do not substitute for browser
verification.

## 13. Remaining limitations

- Implementation is complete but independent review and explicit acceptance are pending.
- PostgreSQL-backed behavior, including the row-lock ordering, partial unique index, transaction
  rollback, database audit writes, and persistent rate-limit behavior, has not been exercised.
- Browser UI and accessibility verification remains outstanding.
- Review authority currently uses the existing platform `admin` role; a finer-grained platform
  evidence-reviewer role is outside this subphase and would require an approved authorization
  design.
- Evidence is reference metadata only. There is no secure file upload, reviewer appeal workflow,
  or evidence-retention/deletion job. Do not upload documents through this feature.
- Existing M1.6.1–M1.6.5 database/browser and independent-review follow-ups remain open. The
  production build continues to warn about a large client bundle.

## 14. Database and deployment change-control confirmation

Migration 0008 was generated and inspected offline and remains unapplied. No database was accessed
or written; no external database writes, migration applications, deployments, commits, or pushes
occurred.
