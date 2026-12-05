# M1.6.1 — Authorization Foundation and Existing Employer Access Remediation

## 1. Existing authorization gaps discovered

Before this change, the opportunity API required a session-authenticated user, and the PostgreSQL storage layer scoped employer operations to active memberships in the owning organization. Candidate-owned application reads and withdrawals were separately scoped to the authenticated candidate. Existing organization-ID and application-ID lookups therefore prevented ordinary cross-organization access.

The gap was that these storage checks tested only membership status, not membership role or a named permission. Every active member could create, edit, and transition opportunities; list and read candidate applications; change application status; and read or add internal notes. In effect, the legacy `employer` role had the same recruitment access as `owner`, and there was no centralized organization permission policy. Unsupported role values were not explicitly rejected by authorization code (although the current database constraint limits persisted roles).

Public opportunity routes returned public opportunity projections only. The legacy `/api/jobs` mutation routes were already disabled, and the compatibility reads used public opportunity storage. Candidate application routes already used candidate ownership checks; those checks and consent-based snapshots are unchanged.

The checkout has no standalone M1.6 design document. The existing [M1 platform foundation audit](M1_PLATFORM_FOUNDATION_AUDIT.md) identifies a centralized server permission matrix and company-scoped management as roadmap requirements; the [M1.5 report](M1_5_OPPORTUNITIES_AND_TALENT_REPORT.md) documents the opportunity workflow and its prior membership-scoped behavior.

## 2. Files changed and why

- `server/organization-permissions.ts` — central permission identifiers and legacy role mapping; fail-closed membership checks and organization/membership resolution.
- `server/opportunity-storage.ts` — enforces permissions for opportunity and application operations at the storage boundary, including application-ID lookups; writes audit events for denied authorization against known organizations/applications.
- `server/opportunity-routes.ts` — allows status-change reads to request the manage permission rather than relying on the ordinary application-read permission.
- `server/organization-permissions.test.ts` — tests the role matrix and fail-closed membership cases.
- `server/opportunity.test.ts` — covers owner and employer recruitment workflows, denied operations, cross-organization application IDs, and membership status/role failures.
- `package.json` — includes the new permission tests in the existing test command.
- `docs/roadmap/M1_6_1_AUTHORIZATION_FOUNDATION_REPORT.md` — this implementation and verification report.

## 3. Permission matrix for legacy roles

| Permission | `owner` | `employer` |
| --- | --- | --- |
| `organization.profile.manage` | Yes | No |
| `organization.members.manage` | Yes | No |
| `organization.settings.manage` | Yes | No |
| `organization.opportunities.manage` | Yes | Yes |
| `organization.applications.read` | Yes | Yes |
| `organization.applications.manage` | Yes | Yes |
| `organization.events.manage` | Yes | No |
| `organization.content.manage` | Yes | No |
| `organization.evidence.submit` | Yes | No |

Only active memberships with a supported role authorize access. Missing, revoked, inactive, malformed, and unsupported memberships fail closed. The map contains only the currently supported persisted roles; future roles can be added centrally without changing the existing database constraints.

## 4. Routes and storage operations protected

The authenticated user continues to come from the established session middleware. Organization and resource checks are enforced again in `opportunityStorage`; frontend route access is not treated as authorization.

| Route / operation | Required permission |
| --- | --- |
| `GET /api/employer/opportunities` | `organization.opportunities.manage` |
| `POST /api/employer/organizations/:organizationId/opportunities` | `organization.opportunities.manage` |
| `PATCH /api/employer/opportunities/:id` | `organization.opportunities.manage` |
| `POST /api/employer/opportunities/:id/transition` | `organization.opportunities.manage` |
| `GET /api/employer/opportunities/:jobId/applications` | `organization.applications.read` |
| `GET /api/employer/applications/:id` | `organization.applications.read` |
| `PATCH /api/employer/applications/:id/status` | `organization.applications.manage` |
| `POST /api/employer/applications/:id/notes` | `organization.applications.manage` |

The same checks protect `createOpportunity`, `listEmployerOpportunities`, `updateOpportunity`, `transitionOpportunity`, `getEmployerApplications`, `getEmployerApplication`, `updateEmployerApplication`, and `addEmployerApplicationNote` in storage. Application reads and note retrieval select candidate/application content only through membership-scoped queries; inaccessible resources continue to return non-enumerating not-found responses. Known-resource denials are audited as `organization_access_denied`, recording the permission and resource identifiers only, not candidate personal data.

Creating an organization remains available to authenticated users and atomically creates the authenticated creator’s active `owner` membership, preserving existing behavior. Organization listing remains restricted to active, supported members. Candidate application submission, candidate-owned reads/withdrawals, public discovery, consent snapshots, retention, and existing successful-operation audit events are unchanged.

## 5. Tests added and results

- Policy tests cover every declared permission for both legacy roles, plus revoked, inactive, missing, malformed, and unsupported memberships.
- Route/storage-workflow tests cover opportunity creation and management, recruiter application listing and detail access, status changes, internal notes, cross-organization application IDs, and denials for revoked, inactive, unsupported, and missing memberships.
- Existing regression tests continue to cover candidate ownership, consent snapshots, private-note projection, status transitions, retention behavior, rate limits, and public opportunity projections.

Results:

- Focused authorization and opportunity tests: **12 passed, 0 failed**.
- Complete configured test suite (`npm test`): **27 passed, 0 failed**.

The API tests use in-memory storage and do not establish PostgreSQL transaction/query behavior. No database-backed tests were run.

## 6. Typecheck, lint, and build results

- TypeScript (`npm run check`): **passed**.
- Lint (`npm run lint`): **not available**; npm reported `Missing script: "lint"` in the existing `package.json`.
- Production build (`npm run build`): **passed** for the Vite client and esbuild server bundle. Vite emitted the existing warning that a minified JavaScript chunk exceeds 500 kB (the generated main chunk was about 974 kB).
- `git diff --check`: **passed**.

## 7. Schema and migration impact

No schema, migration, snapshot, or database constraint changes were made. Membership roles remain `owner` and `employer`; statuses remain `active` and `revoked`. No migration was generated or applied because the authorization foundation is implementable using the existing organization and membership columns.

## 8. Remaining limitations and risks

- M1.6.1 intentionally does not add roles, organization administration routes, invitations, ownership transfers, or organization-linked events/content/evidence workflows. The mapped owner permissions for those future surfaces do not add those surfaces.
- PostgreSQL-backed behavior, including the denied-event insert path, was not exercised; tests use injected in-memory storage. A database-backed test should be run when an authorized test database is available.
- The new permission map prepares for later roles but does not implement M1.6.2–M1.6.8. Existing membership constraints remain authoritative until those roadmap stages.
- The production build still has the large client-chunk warning noted above.

## 9. Change-control confirmation

No database writes, migration applications, deployments, commits, or pushes occurred. No external database was accessed. The work stops at M1.6.1; no later roadmap stage was started.
