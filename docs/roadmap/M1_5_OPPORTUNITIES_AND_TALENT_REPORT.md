# M1.5 — Opportunities and Talent Platform

## Outcome

**ACCEPT WITH FOLLOW-UP**

The application code and focused route tests are complete. Database migrations were prepared but not applied, so the PostgreSQL-backed workflow still requires validation after an authorized migration and test database are available.

## 1. Existing functionality reused

- Reused the M1.4 authenticated user and professional-profile model; no second candidate profile system was introduced.
- Reused the existing `jobs` table for opportunities and the existing job moderation status for review. Opportunity publication lifecycle and moderation approval remain separate.
- Reused the existing authentication, design tokens, shared UI components, and hashed `auth_rate_limits` storage.
- Profile snapshots are generated server-side from the authenticated candidate's profile and the sections they select.

## 2. Opportunity management implemented

- Added organization and organization-membership entities and organization-scoped opportunity operations.
- Employers can create and edit opportunities with title, description, responsibilities, skills, experience, employment type, workplace arrangement, location, optional compensation, deadline, instructions, and publication state.
- Added lifecycle states and validated transitions for draft, published, paused, closed, and archived. New listings start as drafts and remain subject to the existing moderation approval.
- Ownership and membership are resolved on the server from the authenticated user. Client-supplied organization ownership is not used to authorize an operation.
- Legacy job create/delete endpoints are disabled; the compatibility read path returns sanitized opportunity data.

## 3. Public discovery and filtering

- Added public search, filtering, sorting, and pagination for published opportunities.
- Public results require an active, approved, published opportunity whose deadline has not passed. Unpublished listings and private employer/application data are excluded.
- Added discovery and detail interfaces with loading, empty, and error states.
- No recommendation score or verification claim is presented.

## 4. Candidate application workflow

- Candidates can inspect an opportunity, select profile sections to share, submit an application, view its status, and withdraw where allowed.
- Duplicate active applications are prevented by route validation and a partial unique database index; applications to closed or unpublished opportunities are rejected.
- Application ownership comes from the authenticated session, not a submitted candidate identifier.

## 5. Consent and profile-sharing behavior

- Submission requires explicit consent identifying the receiving organization and opportunity.
- The application stores a timestamped consent record and a server-generated snapshot of only the selected profile sections.
- Account email, credential identifiers, and profile evidence URLs are excluded from the snapshot. Professional contact email is included only when the existing profile contact-sharing setting permits it.
- Skills are labeled self-reported; submitted evidence is not described as reviewed or verified.
- Applications expire after 365 days, or within 30 days of withdrawal if sooner. The cleanup job removes expired application records, private notes, and linked audit records.

## 6. Employer recruitment workflow

- Employers can manage their opportunities and review applications to opportunities they are authorized to manage.
- Employer views include candidate-shared information and submission dates. Validated status transitions cover submitted, under review, shortlisted, interview, selected, rejected, and withdrawn states.
- Employers can record internal notes and candidate-facing decision/status messages. Internal notes are stored separately and omitted from candidate and public response projections.

## 7. Organization and candidate authorization

- Opportunity mutations and application review are scoped to active membership in the owning organization.
- Candidate application reads and withdrawal are scoped to the authenticated candidate.
- Public opportunity projections exclude candidate and application information; employer projections expose only the candidate-selected snapshot for that application.
- Application and opportunity status changes are validated server-side; frontend route visibility is not treated as authorization.

## 8. Data model and migration files

- Extended the existing `jobs` entity instead of adding a duplicate job entity.
- Added organizations, memberships, application consent/snapshot data, private recruitment notes, audit events, retention data, and indexes/constraints needed by the workflow.
- Prepared migrations:
  - `migrations/0002_m1_5_opportunities_and_talent.sql`
  - `migrations/0003_m1_5_application_retention.sql`
  - `migrations/0004_m1_5_active_application_index.sql`
- Drizzle snapshot metadata accompanies the migration files. Schema generation reported no drift.
- **None of these migrations were applied.** No database writes or database-backed end-to-end tests were performed.

## 9. Security and privacy controls

- Authenticated routes enforce candidate ownership and organization membership; public routes return explicit safe projections.
- Request schemas validate inputs and constrain mutable fields. Status transitions use allow-listed rules.
- Active-application uniqueness is backed by a partial unique index. Discovery and application submission use persistent rate-limit storage and fail closed if that storage is unavailable.
- Sensitive application actions produce audit events. Retention cleanup removes expired application-associated data.
- Trust evidence is not conflated with reputation: organizations and vacancies are not claimed to be independently verified. Existing moderation approval is required for public listing visibility.
- No candidate data is sold or used for unrelated marketing by this workflow.

## 10. Tests and build results

**Implemented and tested in application code:**

- `npm test`: 23 tests passed, including focused opportunity/application route tests for consent, ownership, state transitions, privacy projections, and rate limiting.
- `npm run check`: passed.
- `git diff --check`: passed.
- Isolated Vite client production build: passed.
- Isolated esbuild server production build: passed.
- Static SPA smoke requests returned HTTP 200 for public discovery/detail and candidate/employer deep links.
- Schema generation reported no drift.

The API tests use injected in-memory storage; they do not prove PostgreSQL query, migration, transaction, index, or retention-job behavior. The client build reports the existing large-chunk warning (approximately 974 kB minified JavaScript).

## 11. Commercial pilot readiness

The implemented workflow can support a future manually operated campaign for one real employer and vacancy: opportunity publication subject to review, candidate-controlled application consent, evidence labels, employer review, decisions, and feedback/status updates. No employer, vacancy, or candidate supply was fabricated, and no commercial validation or hiring outcome is claimed. Billing and pricing are not implemented.

## 12. Known limitations and deferred features

**Partially implemented / follow-up required**

- Organization creation and membership authorization are implemented, but there is no membership invitation, acceptance, or revocation UI.
- Public listing visibility relies on existing moderation approval. There is no dedicated opportunity reporting/appeals workflow or independent employer/vacancy verification process.
- Retention cleanup is implemented in code but has not been exercised against a database. Immediate deletion on withdrawal is not implemented; the configured retention window is up to 30 days after withdrawal.
- No database-backed API or browser end-to-end test has been run.

**Deferred**

- ATS integrations, AI ranking, automated scheduling, video interviews, payroll, billing/subscriptions, background checks, public candidate rankings, bulk candidate sourcing/scraping, unconsented sharing, and advanced recommendations.
- Commercial claims, guaranteed hiring outcomes, and paid verification.

## 13. Change-control confirmation

- No database writes, migrations, `db:push`, commits, pushes, or deployments occurred.
- No files were staged.
- Pre-existing worktree changes were preserved; no reset, stash, discard, or overwrite was performed.

## Status classification

| Classification | Scope |
| --- | --- |
| **Implemented and tested** | Application/API behavior covered by focused in-memory route tests; client/server builds, type check, static route smoke tests, and whitespace check passed. |
| **Implemented but not database-validated** | Schema changes, migrations, PostgreSQL persistence/transactions/indexes, and database-backed retention behavior. |
| **Partially implemented** | Organization membership administration, dedicated opportunity reporting/verification, and database/browser end-to-end validation. |
| **Deferred** | Features listed above, including billing, ATS integrations, AI ranking, and automated interview workflows. |

**ACCEPT WITH FOLLOW-UP**
