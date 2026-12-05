# M1.6.8 — Security, Privacy, Regression and Acceptance

## 1. Objective

Run the final M1.6 organization security/privacy/regression gate across authentication, centralized
authorization, organization isolation, membership/invitations, ownership safeguards, public
projections, evidence review, recruitment privacy, event/content integration, and migration safety.
Resolve substantiated critical/high findings before acceptance and report any required verification
that cannot be completed without authorized database or browser infrastructure.

## 2. Existing implementation inspected

- M1.6.1 centralized organization permission policy, opportunity/application route and storage
  boundaries, and audit events.
- M1.6.2–M1.6.7 organization profile, membership/invitation, public page/directory, evidence,
  opportunity integration, event, and content features and their reports.
- Existing user authentication/session middleware, same-origin protections, request validation,
  audit storage, candidate consent snapshots, application privacy, retention logic, public event and
  content projections, and platform moderation routes.
- The Drizzle journal, generated M1.6 migrations, and the M1.6.7 SQL and snapshot.
- A read-only security review of the M1.6.1–M1.6.7 changes was performed before this gate's
  implementation changes. The reviewer reported one medium-severity unsafe-link finding and no
  other substantiated finding in its reviewed scope.

## 3. Changes made

- Fixed the review finding by adding strict HTTPS-only, credential-free URL validation to
  organization event/content create and update schemas for registration, image, video, promotion,
  and external-link fields. Blank optional fields normalize to null.
- Added a browser-side safe-link projection that refuses non-HTTPS, relative, malformed, or
  credential-bearing URLs before rendering legacy stored event/content links as anchors.
- Removed data-URL upload controls from organization event/content contribution forms; no secure
  upload service exists in this application.
- Added schema, API-route, and URL-rendering regression tests. Existing membership, tenant-isolation,
  invitation replay/expiry, ownership, evidence-review, recruitment privacy, moderation, and
  application tests remain in the full suite.
- Kept security review finding severity and disposition explicit below. The code fix was tested,
  but the original reviewer was not relaunched to review the patch; acceptance therefore remains
  pending.

### Security review finding and disposition

| # | Severity | File | Lines | Vulnerability | Confidence |
|---|----------|------|-------|---------------|------------|
| 1 | 🟡 MEDIUM | shared/schema.ts | 897-926 (pre-fix) | Organization event/content URL fields accepted unsafe schemes that could become executable links after moderation | 9/10 |

**Disposition:** Fixed in `shared/schema.ts` with HTTPS-only validation, and in
`client/src/lib/safe-url.ts` with a final render-time guard for previously stored values. The
organization forms no longer expose data-URL file-upload controls. Automated tests reject
`javascript:`, `data:`, plain HTTP, and credential-bearing HTTPS values and verify the rendering
guard. No critical or high-severity issue was reported by the review. The reviewer did not validate
PostgreSQL or browser execution.

## 4. Files changed

- `shared/schema.ts` — organization event/content HTTPS URL validation.
- `client/src/lib/safe-url.ts`, `client/src/lib/safe-url.test.ts` — safe-link projection and focused
  regression test.
- `client/src/pages/event-detail.tsx`, `client/src/pages/content-detail.tsx` — guard externally
  supplied links before anchor rendering.
- `client/src/pages/create-event.tsx`, `client/src/pages/create-content.tsx` — suppress unsupported
  data-URL file uploads on organization-scoped forms.
- `server/organization-integration.test.ts` — unsafe-URL schema and route regression cases.
- `package.json` — runs the safe URL test in the configured suite.
- `docs/roadmap/M1_6_7_ORGANIZATION_INTEGRATION_REPORT.md` — records the implemented remediation
  and final test results.
- `docs/roadmap/CYBERCONNECT_MASTER_PROGRESS_TRACKER.md` — records M1.6.7 status, evidence, and
  outstanding acceptance blockers.
- `docs/roadmap/M1_6_8_SECURITY_AND_ACCEPTANCE_REPORT.md` — this gate's evidence and disposition.

The M1.6.1–M1.6.7 files reviewed are enumerated in their respective reports.

## 5. Data model and migration impact

The security fix changes validation and rendering only; it adds no schema fields or migration.
M1.6 migrations in the current implementation worktree are:

| Migration | Purpose | Status in this execution |
|---|---|---|
| `0005_m1_6_2_organization_profile.sql` | Add organization profile fields | Generated offline; not applied |
| `0006_m1_6_3_membership_and_invitations.sql` | Membership roles and invitation lifecycle | Generated offline; not applied |
| `0007_m1_6_4_public_organization_pages.sql` | Public-profile opt-in field | Generated offline; not applied |
| `0008_m1_6_6_organization_evidence.sql` | Evidence lifecycle and expiry | Generated offline; not applied |
| `0009_m1_6_7_organization_integrations.sql` | Event/content organization associations and indexes | Generated offline; not applied |
| `0010_m1_6_3_system_invitation_expiry_audit.sql` | Explicit system actor for automatic invitation expiry | Generated offline; not applied |

An offline Drizzle generation rerun reported no schema changes. No PostgreSQL catalog was queried;
M1.6 migrations 0005–0010 are documented as generated offline and not applied in this worktree, but
the database's actual/external applied-migration state is not independently verified. Prior M1.4
and M1.5 report follow-ups about migration state and unverified database behavior remain.

## 6. API behavior

- Organization APIs validate organization/resource IDs, input shape, bounds, and the requested
  operation; missing or inaccessible tenant resources use non-enumerating 404 responses.
- M1.6.1 opportunity/application operations continue to authorize recruitment permissions and scope
  reads/writes by organization. Application notes and candidate snapshots are not included in
  organization profile, event, content, public-directory, or evidence projections.
- Organization event/content URLs accept only safe HTTPS values. Public event/content projections
  omit raw organization IDs and expose only a public organization's name.
- Existing authentication, evidence review, invitation, and membership routes retain their
  documented validation and error conventions.

No live API, external service, or database request was performed during this gate.

## 7. Authorization

- The centralized role map preserves legacy `owner` and `employer` compatibility and maps newer
  roles without adding role comparisons to route handlers.
- Missing, inactive, revoked, malformed, and unsupported memberships fail closed in policy and
  route tests.
- Recruiter permissions cover recruitment operations only; event/content/evidence management is
  separately granted; profile/settings/member-management and platform review remain separately
  protected.
- Storage rechecks organization permission and resource organization. Candidate read/status/note
  operations retain recruitment authorization and cross-organization isolation.
- Invitation acceptance remains token-bound, single-use, expiry-checked, and non-enumerating.
  Ownership transfer/removal checks protect the last active owner.
- Platform evidence review requires platform-admin authorization and prevents an organization
  member from reviewing its own organization's submission.

Browser route guards remain UX only; server authorization is authoritative.

## 8. Privacy and audit controls

- Public organization pages and event/content attribution use explicit public projections; private
  membership, invitation, evidence-reference, reviewer-note, audit, and candidate data are excluded.
- Opportunity application snapshots remain consent-scoped; internal application notes remain
  accessible only through authorized recruitment workflows.
- Organization event/content actions, evidence submission/review, membership/invitation changes,
  and sensitive opportunity operations preserve the documented audit behavior. Audit payloads
  avoid passwords, session secrets, OTPs, invitation tokens, and candidate personal data.
- The new URL guard prevents unsafe anchor schemes; this does not make arbitrary third-party
  HTTPS content trustworthy or provide media hosting.

In-memory tests do not establish persistent audit-event behavior or transaction isolation.

## 9. Frontend behavior

- Employer workspace actions are shown according to the server-returned permission projection.
  Organization contribution lists and forms display bounded loading/error/empty states.
- Event edits and content edits explicitly return resources to platform moderation; content remains
  unpublished until approved and explicitly published by its author.
- Public content/event details suppress unsafe legacy external links. Organization contribution
  forms do not offer unsupported data-URL uploads.
- Public pages, membership and invitation views, evidence panels, directory filters, and existing
  opportunity workflows remain wired to their respective APIs.
- No browser visual, keyboard, screen-reader, responsive, or end-to-end interaction check was
  performed.

## 10. Tests and exact results

- Focused organization integration and safe-link tests:
  `npx tsx --test server/organization-integration.test.ts client/src/lib/safe-url.test.ts server/opportunity.test.ts`
  — **14 passed, 0 failed**.
- Complete configured suite (`npm test`) — **55 passed, 0 failed**.
- Coverage includes:
  - Every centralized organization role mapping and missing, malformed, inactive, revoked, and
    unsupported membership denial.
  - Cross-organization access and organization-scoped opportunity/application operations.
  - Invitation single-use/replay, expiry, supersession, decline, token mismatch, and in-memory
    concurrent last-owner safeguards.
  - Public organization projections, directory validation/pagination, and profile/settings
    authorization.
  - Evidence submission/review authority, expiry, bounded queue behavior, and organization-member
    reviewer denial.
  - Event/content author/organizer enforcement, moderation reset, publication, cross-organization
    denial, unsafe URL validation, and render-time URL filtering.
  - Existing authentication/session/OTP, professional profile, opportunity, and candidate-consent
    privacy regressions.
- These are configured unit/in-memory route tests. They do not prove PostgreSQL locking,
  transaction rollback, foreign-key/index behavior, persisted audit records, or production
  deployment behavior.

## 11. Build, typecheck, lint, and migration checks

- `npm run check` — **passed**.
- `npm run build` — **passed**. Vite emitted a large-client-chunk warning; the generated client JS
  was 1,032.17 kB minified. Client and server bundles completed.
- No lint script is configured in `package.json`.
- `env -u DATABASE_URL npm run db:generate` — **passed**, reporting no schema changes after the
  reviewed offline migration generation.
- `git diff --check` — **passed** after implementation and report/tracker changes.

## 12. Browser verification

No browser automation or interactive browser QA was available/performed. No visual, responsive,
keyboard, screen-reader, or end-to-end browser verification is claimed. The build and tests do not
substitute for this required release evidence.

## 13. Remaining limitations and acceptance decision

**M1.6.8 status: Blocked pending acceptance.** The security implementation and configured checks are
complete, but the M1.6 acceptance gate cannot be accepted because:

- No authorized isolated PostgreSQL test database was used. The required M1.6.1 permission-resolver
  database tests, transaction/locking/revocation concurrency checks, persisted audit verification,
  and migration/FK/index behavior remain unverified.
- Browser visual/accessibility/interactions were not verified.
- F-01, F-02, and F-03 have been accepted at code level following independent reviews. This does not
  constitute phase acceptance: M1.6.3 and M1.6.7 remain implementation-complete pending broader
  independent acceptance, and the other M1.6.2–M1.6.6 phase decisions/follow-ups remain as recorded
  in the tracker. M1.6.1 retains its accepted-with-follow-ups status.
- M1.4/M1.5 and historical M0 runtime/database/recovery/security follow-ups remain open as recorded
  in the master tracker.
- The production build retains a large-client-bundle warning. No lint script is configured.

The read-only security reviewer reported one medium unsafe-link issue, which was fixed and regression
tested. No critical/high issue was reported in that review. The reviewer did not independently
review the remediation patch, so the original review finding's remediation still awaits follow-up
review.

## 14. Database and deployment change-control confirmation

Migrations 0005–0010 are documented as generated offline and unapplied in this worktree; their actual
database migration state was not independently verified. No database or external service was
accessed or written, no migration was applied, and no deployment, commit, push, or Git-history rewrite
occurred. PostgreSQL correctness remains unverified.
