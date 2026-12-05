# M1.6.2 — Organization Profile Model and Editing

## 1. Existing model inspected

The canonical `organizations` table already stored the organization ID, name, HTTPS website, evidence status, creator relationship, and timestamps. Memberships, jobs, applications, and audit events already referenced that table. There was no separate organization-profile entity and no organization profile read/edit API or screen.

Existing organization creation creates an organization and active `owner` membership in one transaction. Organization listing is based on active memberships. These existing records and relationships are preserved.

## 2. New profile fields and rationale

The existing `name` and `website` fields remain the canonical name and website; they were not duplicated. Added nullable fields to the same organization row:

| Field | Purpose | Validation / limit |
| --- | --- | --- |
| `description` | Concise organization overview | 2,000 characters |
| `industry` | Primary cybersecurity domain using a controlled set of values | 11 allowed values |
| `organizationType` | Broad organization classification | 6 allowed values |
| `headquartersCountry` | Optional headquarters country label | 100 characters |
| `headquartersCity` | Optional headquarters city | 120 characters |
| `logoUrl` | Optional externally hosted logo link without introducing upload infrastructure | HTTPS URL, no credentials, max 2,048 characters |

Optional text is trimmed and blank values normalize to `null`. Website and logo URLs are limited to HTTPS and reject embedded credentials. No certification, verification, partnership, employee-count, or performance claims were added.

## 3. Schema and migration impact

- Updated the canonical Drizzle definition in `shared/schema.ts`.
- Generated the migration offline with the repository’s `npm run db:generate` workflow.
- Added `migrations/0005_m1_6_2_organization_profile.sql`, containing only six nullable `ALTER TABLE "organizations" ADD COLUMN` statements.
- Added the generated Drizzle snapshot and journal entry. Snapshot review confirmed only the six organization columns were added.
- No migration was applied; no database URL or external database was used.

Existing fields, constraints, memberships, and foreign-key relationships remain unchanged. Existing organization rows receive `NULL` for the newly added profile fields.

## 4. API endpoints and validation behavior

- `GET /api/employer/organizations/:organizationId/profile` returns the safe profile projection and `permissions.canManageProfile` to active supported members who hold at least one organization permission.
- `PATCH /api/employer/organizations/:organizationId/profile` performs a partial update authorized by `organization.profile.manage`.
- The strict Zod schema accepts only `name`, `website`, `description`, `industry`, `organizationType`, `headquartersCountry`, `headquartersCity`, and `logoUrl`. Unknown, immutable, evidence, membership, and audit fields are rejected.
- Partial updates leave omitted values unchanged and update `updatedAt`. Empty optional values clear their fields to `NULL`; invalid input returns HTTP 400.
- Missing or inaccessible organizations return the same not-found response. The read projection excludes creator IDs, membership records, and audit history.
- No public profile endpoint was added.

## 5. Permission enforcement

The server-side policy in `server/organization-permissions.ts` remains the single role-to-permission mapping. Reads require active supported membership; edits require `organization.profile.manage`, currently granted to `owner` and `administrator`. Ownership transfer remains a separate permission and is not granted to administrators. The storage method revalidates input and independently enforces the profile permission before updating. Client visibility is not an authorization boundary.

Active employers can view the member-only profile but cannot edit. Missing, revoked, unsupported, or cross-organization users cannot read or update it. No ownership, membership, invitation, or role-management behavior was added.

## 6. Frontend screens and interactions

- Added the authenticated `/employer/organizations/:organizationId/profile` screen.
- The employer dashboard shows a “Manage profile” link when the server-projected permissions include `canManageProfile` (owners and administrators under the current centralized policy).
- The screen provides an organization selector when the current user belongs to multiple organizations.
- Owners and administrators receive an editable, responsive form with shared design-system controls, client-side schema validation, loading/saving/success/error feedback, and preserved input on validation or save failure.
- Members without profile-management permission receive a read-only profile with a clear owner/administrator editing notice and no functional-looking edit controls.
- The screen works with existing theme tokens and does not render arbitrary logo content or imply verification.

## 7. Audit and privacy handling

Successful updates use the existing `opportunity_audit_events` mechanism with action `organization_profile_updated`. Audit details include only the sorted names of changed fields, not profile values or personal data. Existing denied-write auditing is retained through the M1.6.1 permission helper. Profile editing cannot change evidence status; all profile projections continue to report the existing evidence status as `unverified`.

## 8. Tests and actual results

Added `server/organization-profile.test.ts` to cover:

- Valid updates, trimming, blank-to-null normalization, and preservation of omitted fields.
- HTTPS website/logo restrictions, URL credentials, field bounds, controlled industry/type values, empty updates, and rejection of immutable/unknown fields.
- Owner read/update, employer read-only access, revoked/missing/unsupported membership denial, and cross-organization non-disclosure.
- Authentication and API enforcement independent of frontend route restrictions.

Actual results:

- Focused organization profile tests: **5 passed, 0 failed**.
- M1.6.1 permission and opportunity regression tests: **12 passed, 0 failed**.
- Full configured test suite (`npm test`): **32 passed, 0 failed**.

These API tests use in-memory storage adapters; they do not prove PostgreSQL query, transaction, audit-write, or migration behavior.

## 9. Typecheck, lint, and build results

- `npm run check`: **passed**.
- `npm run lint`: **unavailable**; the package has no `lint` script (`Missing script: "lint"`).
- `npm run build`: **passed** for the Vite client and esbuild server bundle. Vite reports the existing large-chunk warning; the generated client JavaScript chunk is about 985 kB.
- `git diff --check`: **passed**.
- `npm run db:generate`: **passed offline**, generating the additive migration and snapshot; generated SQL was reviewed as described above.

## 10. Remaining limitations and follow-ups

- The migration must be reviewed and applied later through the separately authorized database process before these new fields can be used in a deployed database.
- PostgreSQL-backed endpoint and audit behavior remains unverified because no test database was accessed.
- During the M1 execution continuation, the profile schema, route, storage checks, immutable-field validation, partial-update behavior, frontend, migration SQL, journal/snapshot, and focused profile tests were re-inspected. The focused profile tests passed again; no concrete profile defect was identified in that review.
- This was an implementation-side review, not the independent acceptance review. M1.6.2 remains **Implementation complete — pending review** until an independent reviewer records an explicit decision.
- Country and city are validated as bounded text, not standardized location codes.
- Logo support is URL-only; uploads, image proxying, and public rendering are not part of this subphase.
- Public organization pages/discovery, verification, and later M1.6 subphases remain out of scope.

## 11. Change-control confirmation

No database writes, migration applications, external database access, deployments, commits, or pushes occurred. The working tree contained the uncommitted M1.6.1 implementation at task start; those changes were preserved and not redone or removed. Work stops at M1.6.2.

## 12. Independent-review corrections

- The multi-organization profile selector now consumes the same allowlisted organization summary as the employer organization-list API and renders organization names only. It does not display or depend on internal membership roles.
- Profile editing is available to owners and administrators through `organization.profile.manage`; ownership transfer remains a distinct permission.
- Profile update storage performs the authorization check, organization update, and `organization_profile_updated` audit insert using the same transaction executor. Existing profile tests use an in-memory storage adapter and do not establish PostgreSQL persistence or rollback behavior. Those database-level checks remain outstanding.
- Correction verification: `npx tsx --test server/organization-profile.test.ts server/organization-list-query.test.ts client/src/lib/organization-workspace-navigation.test.ts` passed **17/17**; `npm test` passed **89/89**; `npm run check`, `npm run build`, and `git diff --check` passed. The build retains the existing large-chunk warning. These checks do not verify PostgreSQL persistence or transaction rollback.
- M1.6.2 remains **Implementation complete — pending broader independent acceptance**. PostgreSQL/persistence, audit rollback, membership-revocation concurrency, and browser/accessibility verification remain follow-ups.
