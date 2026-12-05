# CyberConnect Master Progress Tracker

**Canonical roadmap tracker** for the CyberConnect repository at
`https://github.com/Ykhanna0001/TCC`, branch `feature/m1-6-organization-network`.

This tracker preserves the numbered roadmap supplied for the project. It does not rename,
reorder, merge, or add subphases. Statuses use only the agreed status vocabulary. A subphase
marked **Implementation complete — pending review** is not accepted until an independent review
and explicit acceptance decision are recorded here.

## 1. Overall roadmap and phase statuses

| Phase | Objective | Status | Acceptance / evidence |
|---|---|---|---|
| M0 — Verify and Stabilize Existing Application | Stabilize the existing application, authentication/security baseline, and database/recovery readiness. | **Accepted with follow-ups** | Current tracker baseline calls this “Completed with follow-ups.” The historical [M0 consolidated report](../audits/M0_CONSOLIDATED_COMPLETION_REPORT.md) records an M0 exit assessment of **BLOCKED** pending database identity, migration, backup/restore, integration-test, dependency, and runtime work. This discrepancy is retained for follow-up; the report is not rewritten. |
| M1 — New Platform Foundation | Establish the platform foundation and complete M1.1–M1.6. | **Blocked** | [M1 master completion report](M1_MASTER_FOUNDATION_COMPLETION_REPORT.md): M1.1–M1.5 retain their prescribed statuses. M1.6.8 and the M1.6 parent gate remain blocked pending independent review, PostgreSQL-backed verification, and browser/accessibility evidence; M1 is not accepted. |
| M2 — Implement Six Product Pillars | Implement the six named product pillars. | **Not started** | Every M2 subphase remains not started. |
| M3 — Integrate Stakeholder Experiences | Integrate the stakeholder experiences across the platform. | **Not started** | No M3 subphases are defined in this tracker. |
| M4 — Pilot-Ready Release | Prepare and validate a pilot-ready release. | **Not started** | No M4 subphases are defined in this tracker. |
| M5 — Commercial Pilots and Expansion | Conduct commercial pilots and expand based on evidence. | **Not started** | No M5 subphases are defined in this tracker. |

No phase is declared complete based on a single accepted subphase. M1 remains in progress until all
required M1 subphases are accepted and phase-level criteria are met.

## 2. Full subphase register

### Historical M0 work items recorded in the completion report

The M0 report uses these numbered work-item identifiers, so they are retained for traceability.
Their row statuses describe the evidence and blocker state; they do not silently override the
requested M0 parent status or the report’s blocked M0 exit assessment.

| Historical item | Objective | Status | Report / verification evidence | Acceptance decision | Outstanding follow-ups | Dependencies | Last update |
|---|---|---|---|---|---|---|---|
| M0.4 Security remediation | Remediate authentication, authorization, CSRF, OTP, provisioning, logging, and input-validation security findings. | **Implementation complete — pending review** | [M0 consolidated report](../audits/M0_CONSOLIDATED_COMPLETION_REPORT.md), security remediation matrix; focused tests and type/build checks recorded as passed. | No separate independent acceptance decision is recorded; M0 exit assessment remains BLOCKED. | PostgreSQL session/OTP integration tests; remaining legacy route validation/log review; historical cookie/session and credential follow-up; dependency advisory review; supported-runtime/deployment validation. | Existing application/authentication baseline and M0 security findings. | 2026-11-23 (report commit date). |
| M0.5.3 Neon backup and recovery | Establish verified database backup and recovery readiness. | **Blocked** | Same M0 report, Neon backup and recovery section; backup design and recovery runbook documented. | Not accepted; backup creation and restore drill were explicitly pending. | Verify project/branch and history settings; approve destination, encryption/key custody, retention and operator; create independent backup and test isolated restore. | Verified database identity, authorized operator, isolated recovery target, and approved recovery policy. | 2026-11-23 (report commit date). |
| M0.5.4 Database schema report | Document canonical schema and safe migration/readiness requirements. | **Blocked** | Same M0 report, database schema report; offline baseline and static consistency checks recorded. | Not accepted as database-ready; live catalog and migration application were not verified. | Verify isolated development target and catalog; approve recovery point; separately authorize migration and DB-backed checks. | M0.5.3 recovery readiness and confirmed development database identity. | 2026-11-23 (report commit date). |

### M1 — New Platform Foundation

| Subphase | Objective | Status | Implementation report / evidence | Acceptance decision | Outstanding follow-ups | Dependencies | Last update |
|---|---|---|---|---|---|---|---|
| M1.1 Application Foundation | Establish the canonical React/Vite and Express application foundation, public/authenticated routes, and role-aware navigation. | **Accepted** | [M1.1 report](M1_1_APPLICATION_FOUNDATION_REPORT.md): tests, typecheck, isolated build, and static route smoke checks passed. | Accepted checkpoint carried from the project status baseline. | Resolve the `.replit` `dist/index.cjs` versus package `dist/index.js` launch discrepancy; confirm whether external deployments still serve the retained Python/FastAPI apps; validate exact production runtime and supported Node version. | Existing M0 security foundation and runtime decision. | 2026-11-24 (report commit date). |
| M1.2 Design System | Establish semantic visual tokens, light/dark themes, shared components, and accessibility/responsive foundations. | **Accepted** | [M1.2 report](M1_2_DESIGN_SYSTEM_REPORT.md): tests, typecheck, isolated build, and static-route checks passed. | Accepted checkpoint carried from the project status baseline. | Browser visual inspection, responsive/device screenshots, keyboard/assistive-technology review, exhaustive contrast audit, and the large-client-bundle follow-up remain outstanding. | M1.1. | 2026-11-24 (report commit date). |
| M1.3 Public Website | Provide accurate public product information and existing public discovery experiences without unsupported claims. | **Accepted** | [M1.3 report](M1_3_PUBLIC_WEBSITE_REPORT.md): tests, typecheck, isolated builds, and static route smoke checks passed. | Accepted checkpoint carried from the project status baseline. | Browser visual/accessibility QA, live API validation, bounded server-side pagination/search, and large-client-bundle/image optimization remain outstanding. | M1.1, M1.2. | 2026-11-24 (report commit date). |
| M1.4 Professional Network | Implement private-by-default professional profiles and opt-in public discovery. | **Accepted with follow-ups** | [M1.4 report](M1_4_PROFESSIONAL_NETWORK_REPORT.md): 15 tests, typecheck, isolated client/server builds, and route smoke checks passed. | Accepted with follow-ups, as recorded by the project status baseline and the report’s verdict. | Migration and database behavior remain unverified; profile-specific rate limiting/audit log; discovery pagination/rate limiting; controlled image hosting; browser visual QA; resolve the noted database-backed validation gap before production use. | M1.1–M1.3; profile/privacy policy and migration review. | 2026-11-24 (report commit date). |
| M1.5 Opportunities and Talent | Implement organization-scoped opportunities, consent-based applications, employer review, privacy, and retention. | **Accepted with follow-ups** | [M1.5 report](M1_5_OPPORTUNITIES_AND_TALENT_REPORT.md): 23 tests, typecheck, isolated builds, static route checks, and schema generation reported passed. | Accepted with follow-ups, as recorded by the report. | Prepared migrations remain unapplied and PostgreSQL query/transaction/index/retention behavior is unverified; no DB-backed or browser end-to-end testing; the M1.5-era absence of organization membership invitation/acceptance/revocation UI was addressed by M1.6.3, but its DB-backed behavior and delivery remain unverified; dedicated opportunity reporting/appeals and independent organization/opportunity verification absent; retention cleanup untested and withdrawal data retained for up to 30 days; large client chunk warning remains. | M1.1–M1.4; consent, ownership, retention, and audit contracts. | 2026-11-24 (report commit date); follow-up disposition updated 2026-12-05. |
| M1.6 Organization Network | Build organization profile, membership, discovery, trust, and integration capabilities through exactly eight defined subphases. | **Blocked** | See M1.6.1–M1.6.8 reports below; M1.6.1 acceptance is preserved with follow-ups. | Not accepted; M1.6.8 cannot pass the acceptance gate without independent review, PostgreSQL-backed checks, and browser/accessibility verification. | Complete independent review of M1.6.2–M1.6.7; verify database transactions/audit/migration behavior in an authorized isolated database; perform browser visual/accessibility testing; resolve documented M1.4/M1.5 and M0 follow-ups. | M1.1–M1.5; centralized authorization and existing organization/opportunity relationships. | 2026-12-05. |

### M1.6 — Organization Network subphases

| Subphase | Objective | Status | Implementation report / verification evidence | Acceptance decision | Outstanding follow-ups | Dependencies | Last update |
|---|---|---|---|---|---|---|---|
| M1.6.1 Authorization Foundation and Existing Employer Access Remediation | Centralize organization-level permissions and close legacy employer recruitment access gaps without schema-role changes. | **Accepted with follow-ups** | [M1.6.1 report](M1_6_1_AUTHORIZATION_FOUNDATION_REPORT.md): focused authorization/opportunity tests 12 passed; complete configured suite 27 passed; TypeScript and production build passed; lint script unavailable. API tests used in-memory storage. | Accepted with follow-ups per current project status baseline; no independent database-backed review is recorded. | PostgreSQL-backed authorization and denied-event audit verification; direct tests for the database permission resolver; concurrency review for membership revocation versus sensitive operations; final security regression gate in M1.6.8. | M1.5 opportunity/application workflow; existing membership schema and audit conventions. | 2026-12-05. |
| M1.6.2 Organization Profile Model and Editing | Add structured organization profile fields, owner-authorized editing, validation, audit, and member-facing employer UI. | **Implementation complete — pending review** | [M1.6.2 report](M1_6_2_ORGANIZATION_PROFILE_REPORT.md): 5 profile tests passed on review; full 41-test suite, TypeScript, build, and `git diff --check` pass in the current tree; additive migration generation and SQL/snapshot inspected. | Implementer review found no concrete defect; independent source-diff/report review and explicit acceptance decision remain outstanding. | Database-backed behavior remains unverified; migration unapplied; no configured lint script; visual/browser QA outstanding; independent review still required. | M1.6.1 permission policy; existing organizations/memberships, audit table, and employer workspace. | 2026-12-05. |
| M1.6.3 Membership Roles, Invitations and Ownership Safeguards | Add explicit roles, safe membership lifecycle/invitations, and last-owner/transfer safeguards while preserving legacy access. | **Implementation complete — pending broader independent acceptance** | [M1.6.3 report](M1_6_3_MEMBERSHIP_AND_INVITATIONS_REPORT.md): original focused tests 17 passed/full suite 41; F-01 focused 20/full suite 62; F-03/F03-05 focused 31/full suite 88, with typecheck/build/diff checks passed. F-01 and F-03 are accepted at code level following independent review. | Finding-level decisions do not accept M1.6.3. Broader independent phase acceptance remains pending; PostgreSQL persistence, transaction and concurrency behavior remain unverified. | Migrations 0006 and 0010 are documented generated offline/unapplied; actual database migration state unverified. DB locking/index/audit behavior, invitation delivery and `PUBLIC_APP_URL`, visual/browser/accessibility QA, pagination controls, and lazy expiry/no scheduler remain follow-ups. | M1.6.1 permission policy; M1.6.2 profile model; existing audit/email/rate-limit systems. | 2026-12-05. |
| M1.6.4 Public Organization Pages | Add public organization pages using approved, privacy-safe profile projections. | **Implementation complete — pending review** | [M1.6.4 report](M1_6_4_PUBLIC_ORGANIZATION_PAGES_REPORT.md): focused profile/public route tests 8 passed; full configured suite 44 passed; TypeScript/build and offline migration generation passed; final `git diff --check` passed. | Independent review and explicit acceptance decision remain outstanding. | Migration 0007 remains unapplied; PostgreSQL row-lock/transaction/audit behavior and browser visual/accessibility QA are unverified; large-client-bundle warning remains. | M1.6.2 profile model; M1.6.3 membership/ownership safeguards; public privacy requirements. | 2026-12-05. |
| M1.6.5 Organization Directory and Discovery | Add organization directory and discovery behavior. | **Implementation complete — pending review** | [M1.6.5 report](M1_6_5_ORGANIZATION_DIRECTORY_REPORT.md): focused directory/public route tests 4 passed; full configured suite 45 passed; TypeScript/build and migration drift checks passed; `git diff --check` passed. | Independent review and explicit acceptance decision remain outstanding. | No database-backed query/rate-limit validation; no browser visual/accessibility QA; page/limit caps and large-client-bundle warning remain. | M1.6.4 public organization pages and privacy-safe organization projections. | 2026-12-05. |
| M1.6.6 Evidence Submission and Trust Review Foundations | Establish organization evidence submission and trust-review foundations. | **Implementation complete — pending review** | [M1.6.6 report](M1_6_6_EVIDENCE_AND_TRUST_REVIEW_REPORT.md): focused evidence/profile tests 9 passed; full configured suite 50 passed; typecheck/build and offline migration generation passed; rerun reported no schema drift; `git diff --check` passed. | Independent review and explicit acceptance decision remain outstanding; in-memory route tests do not establish PostgreSQL behavior. | Migration 0008 remains unapplied; PostgreSQL transactions/constraints/audit/rate-limit behavior and browser/accessibility QA are unverified; no upload or appeal workflow; existing M1.6.1–M1.6.5 follow-ups remain. | M1.6.1 centralized evidence permission; M1.6.4 public status projection; existing platform-admin middleware and audit storage. | 2026-12-05. |
| M1.6.7 Opportunities, Events and Content Integration | Integrate organization context with opportunities, events, and content. | **Implementation complete — pending broader independent acceptance** | [M1.6.7 report](M1_6_7_ORGANIZATION_INTEGRATION_REPORT.md): F-02 correction checkpoint focused tests 37/full suite 74; earlier 34/71 counts are historical. The later F-03/F03-05 checkpoint reports focused 31/full suite 88 in the M1.6.3 report. Typecheck/build/diff checks passed at their respective checkpoints. | F-02 is accepted at code level following independent review. M1.6.7 broader phase acceptance remains pending; query-construction tests do not establish PostgreSQL behavior. | Migrations 0009 and 0010 are documented generated offline/unapplied; actual database migration state unverified. PostgreSQL transactions, indexes, FKs, and audit persistence; browser/accessibility QA; 50-item history cap; existing M1.6.1–M1.6.6 follow-ups remain. | M1.6.1 permissions; M1.6.3 membership roles; relevant event/content ownership contracts. | 2026-12-05. |
| M1.6.8 Security, Privacy, Regression and Acceptance | Perform the final M1.6 security, privacy, regression, and acceptance gate. | **Blocked** | [M1.6.8 security and acceptance report](M1_6_8_SECURITY_AND_ACCEPTANCE_REPORT.md): read-only security review found one medium unsafe-link issue, fixed with URL validation/render guards and regression tests; after current claim/UI cleanup, focused security/integration tests 14 passed, full configured suite 55 passed, typecheck/build, offline migration drift, and `git diff --check` passed. | Not accepted. Original reviewer has not reviewed the remediation; PostgreSQL-backed and browser/accessibility verification remain unavailable. | Independent review the fix; test PostgreSQL authorization, transactions, audit persistence and migration behavior using an authorized isolated DB; complete browser/accessibility QA; close M1.6.1–M1.6.7 review/follow-ups. | M1.6.1–M1.6.7 implementation and follow-ups. | 2026-12-05. |

### M2 — Implement Six Product Pillars

| Subphase | Objective | Status | Implementation report / evidence | Acceptance decision | Outstanding follow-ups | Dependencies | Last update |
|---|---|---|---|---|---|---|---|
| M2.1 Professional Network | Implement the professional network pillar, including capabilities beyond the accepted M1 profile/discovery foundation. | **Not started** | No M2 implementation report; existing M1.4 report is foundation evidence only. | Not reviewed; M2 acceptance decision required. | Preserve M1.4 follow-ups; define remaining M2 scope without treating M1.4 as M2 completion. | M1 foundation; privacy and identity contracts. | Not recorded. |
| M2.2 Opportunities and Talent | Implement the opportunities and talent pillar beyond the M1.5 workflow foundation. | **Not started** | No M2 implementation report; existing M1.5 report is foundation evidence only. | Not reviewed; M2 acceptance decision required. | Preserve M1.5 database, retention, membership, and browser validation follow-ups. | M1.5 workflow and consent/retention contracts; M1.6 organization ownership. | Not recorded. |
| M2.3 Organization Network | Implement the organization network pillar beyond M1.6. | **Not started** | No M2 implementation report; M1.6 reports are foundation evidence only. | Not reviewed; M2 acceptance decision required. | Do not treat either accepted M1.6 subphase as completion of M2.3. | M1.6 subphases and accepted organization authorization/profile foundations. | Not recorded. |
| M2.4 Community and Events | Implement the community and events pillar. | **Not started** | No implementation report for M2.4. | Not reviewed; M2 acceptance decision required. | Define community and event-host authorization and integration requirements. | M1 platform foundation; organization and membership policies where applicable. | Not recorded. |
| M2.5 Knowledge and Research Network | Implement the knowledge and research network pillar. | **Not started** | No implementation report for M2.5. | Not reviewed; M2 acceptance decision required. | Define research identity, publication provenance, and collaboration scope before implementation. | M1 platform foundation; content moderation and attribution policies. | Not recorded. |
| M2.6 Trust and Intelligence Layer | Implement the trust and intelligence pillar. | **Not started** | No implementation report for M2.6. | Not reviewed; M2 acceptance decision required. | Establish evidence, privacy, review, and fairness policy; no verification or reputation claims should be inferred. | M1.6.6 trust foundations; approved trust and evidence policy. | Not recorded. |

No subphases are defined here for M3, M4, or M5. This tracker does not create any.

### Prior M1 audit recommendations retained for traceability

The [M1 platform foundation audit](M1_PLATFORM_FOUNDATION_AUDIT.md) also contains numbered
recommendations M1.7–M1.13. They are retained here without treating them as additional current
formal subphases: the required current M1 structure in this tracker is M1.1–M1.6. Their original
identifiers, names, and order are preserved. Status **Deferred** means they are not currently
authorized as additional numbered M1 subphases; related work already implemented elsewhere does
not silently change their historical identity or acceptance.

| Historical item | Objective retained from the audit | Status | Evidence / disposition and rationale | Outstanding follow-ups | Dependencies | Last update |
|---|---|---|---|---|---|---|
| M1.7 API contract and validation baseline | Standardize Zod input/output contracts, query parsing, error envelope, request ID, and incrementally replace `any` in changed domains. | **Deferred** | Zod validation and safe error patterns exist in touched M1.6 slices; no repository-wide error/request-ID contract or standalone acceptance exists. The full cross-domain standardization is a valid later follow-up, not a separately numbered M1 gate. | Assess endpoint-wide contract, error, request-ID, and `any` coverage if reactivated; maintain domain validation for all new M1.6 routes. | M1.6 authorization boundary; existing schemas and test harness. | 2026-12-05. |
| M1.8 Search/list foundation | Provide bounded, paginated, bookmarkable filters for current listings and only necessary directory-card fields; no search engine or AI matching. | **Deferred** | M1.6.5 implements bounded organization directory search/pagination and public projections. Existing general listing APIs still lack a single consistent pagination contract, so this recommendation is only partially satisfied; broad search is a follow-up rather than an M1.6 acceptance requirement. | Verify limits, stable sorting, and server-side pagination across all listing domains before volume/pilot use. | M1.7 API contract and validation baseline. | 2026-12-05. |
| M1.9 Tests and engineering gates | Add route smoke, API permission/ownership, storage contract, and focused UI accessibility tests; document a non-DB local test path. | **Deferred** | The configured test suite, organization/API authorization tests, TypeScript check, and production build are run for this execution. No browser/accessibility suite or PostgreSQL storage-contract run exists, so M1.9 is not independently accepted; the configured checks support M1 acceptance but do not replace browser/DB gates. | Add/execute isolated PostgreSQL and browser/accessibility gates when infrastructure is authorized/available; do not claim those based on in-memory tests. | Route/API contracts; non-production test infrastructure. | 2026-12-05. |
| M1.10 Moderation/audit contract | Preserve moderation semantics; validate transition type/ID/reason, actor and old/new states, consistent audit output, and future sensitive-action audit integration. | **Deferred** | Existing moderation and M1.6 sensitive-action audit flows are preserved and covered by configured tests, but there is no complete cross-domain audit contract or DB persistence verification. Auditing for sensitive M1.6 paths remains part of its acceptance gate; global standardization is a valid follow-up. | Verify persisted actor/action/target/state/reason records and complete transition coverage in an authorized isolated database. | M1.6 permissions; API contract; additive migration review where needed. | 2026-12-05. |
| M1.11 Refactor by feature slice | Gradually split large route/storage modules while preserving the modular monolith and `IStorage`; avoid unrelated product changes. | **Deferred** | No broad refactor was necessary for the M1.6 deliverables. This is maintainability work, not a required M1 exit criterion; no refactor or acceptance is claimed. | Revisit only when a bounded feature slice needs change and characterization tests cover behavior. | Test coverage and API/permission baseline. | 2026-12-05. |
| M1.12 Notification foundation | Choose a compatible user-facing announcement path, retain admin functionality, and standardize response/error/query and future delivery/read semantics. | **Deferred** | Existing announcement and admin functionality remains present; this execution did not add realtime delivery or claim such capability. No standalone notification foundation/acceptance exists, and it is not a dependency of M1.6. | Verify existing targeted/dismiss/view/click behavior during a separately authorized notification work item; document future delivery semantics before implementation. | API contract and backward compatibility. | 2026-12-05. |
| M1.13 Platform claims and metric policy | Inventory public counters/claims and show only traceable data or explicitly labeled examples. | **Deferred** | Source review found hard-coded creator achievements/zero fallbacks, misleading “Popular Courses” labels on newest-first lists, and “trusted operating network” tagline copy. Current changes remove unsupported creator achievement/analytics, display profile stats as loading/unavailable instead of zero, render platform metrics as unavailable on API failure, rename course lists to “Latest Courses,” and use neutral “developing network” copy. The edits are scoped M1 acceptance cleanup, not a separately accepted M1.13 subphase; no complete claim inventory/owner approval is asserted. | Re-review all public claims/metrics and their source, definition, freshness, eligibility, and owner before release; browser-check relevant states. | Approved metric definitions/data sources and public content review. | 2026-12-05. |

## 3. Current active subphase

The M1.6 implementation sequence through M1.6.8 has been executed, but **M1.6.8 is Blocked** and
the M1.6 parent and M1 remain unaccepted. Focused security/integration tests, the complete
configured suite, typecheck, production build, and offline migration drift check passed after the
M1.13 claim cleanup. Next actions are independent review of the M1.6.8 remediation and
M1.6.2–M1.6.7 implementation, plus authorized isolated PostgreSQL and browser/accessibility
verification. No M2 work is authorized or started.

## 4. Accepted checkpoints and evidence

- **M0:** tracker baseline describes the checkpoint as completed with follow-ups (normalized here
  to the allowed status **Accepted with follow-ups**). The historical report’s **BLOCKED** exit
  assessment and unresolved criteria remain visible under sections 1 and 5; reconcile this status
  discrepancy rather than silently changing the report.
- **M1.1–M1.3:** accepted checkpoints carried from the supplied status baseline and respective
  implementation reports. Reports document tests/typechecks/builds and route verification; browser
  validation remains a caveat where stated.
- **M1.4:** accepted with follow-ups; its report verdict and unresolved work are retained.
- **M1.5:** accepted with follow-ups; its report outcome and database/browser limitations are
  retained.
- **M1.6.1:** accepted with follow-ups per the supplied baseline; the report’s unit/in-memory test
  results do not establish PostgreSQL behavior.
- **M1.6.2:** implementation evidence exists, but acceptance is pending independent review. No
  reviewer decision has been recorded.

Historical M1.1–M1.5 roadmap report files are recorded in Git on 2026-11-24; the consolidated M0
report is recorded on 2026-11-23. The M1.6.1 and M1.6.2 reports and this tracker were created/updated
on 2026-12-05.

## 5. Open follow-ups and blockers

### M0 carry-forward

The [M0 consolidated report](../audits/M0_CONSOLIDATED_COMPLETION_REPORT.md) is the evidence source.
Its exact exit assessment says **BLOCKED**, despite the supplied tracker baseline’s “Completed with
follow-ups” designation. The following report findings remain open or require a current-state
verification before being marked resolved:

- Confirm Neon project/branch identity, database target, live schema/catalog, and environment
  separation; the report did not verify these.
- No baseline migration, backup, or restore drill was applied/tested; establish an authorized,
  isolated development target and approved recovery point before separate approval.
- PostgreSQL session/OTP persistence and OTP expiry/replay/rate-limit/concurrency integration tests
  remain pending; initial admin provisioning was not run.
- The report’s production dependency audit retained a high-severity Zod advisory; re-audit current
  dependency state before release.
- Node 20.18 compatibility and actual Render/proxy/deployment behavior were not tested in that
  report; M1.1 separately records the Python runtime/source-of-truth and `.cjs`/`.js` launch
  discrepancy.
- Historical `cookies.txt` session exposure, possible reused session secret, external credential
  rotation, remaining legacy route validation/logging, media URL/data-URI policy, and data-retention
  review were not resolved by the report. Current state requires verification; do not assume any
  secret remains valid or has been rotated.
- The database schema report identified unindexed FK paths and other schema/retention concerns;
  any schema changes require query evidence and separately reviewed, additive migrations.

### M1.4 carry-forward

- Database-backed schema/query/migration behavior remains unverified; its prepared migration was
  not applied.
- No profile-specific rate limit or profile-change audit log; discovery has no pagination or
  dedicated rate limiting.
- HTTPS profile images load from user-selected remote hosts; evaluate controlled hosting/proxying.
- Browser visual inspection, keyboard/screen-reader review, and exhaustive contrast testing were
  not performed.
- The large client bundle warning remains.

### M1.5 carry-forward

- M1.5 migrations remain unapplied; PostgreSQL persistence, transaction, index, and retention
  behavior remains unverified.
- No database-backed API or browser end-to-end validation was performed; retention cleanup was not
  exercised against a database.
- Membership invitation, acceptance, and revocation UI is absent; dedicated opportunity
  reporting/appeals and independent organization/opportunity verification are absent.
- Withdrawn applications may remain for up to 30 days under the existing retention policy.
- The large client bundle warning remains.

### M1.6 carry-forward

- **M1.6.1:** PostgreSQL authorization and denied-event audit verification; direct tests of the
  database permission resolver; membership revocation versus sensitive-operation concurrency
  review; final security regression gate in M1.6.8.
- **M1.6.2:** independent source-diff/report review; database-backed behavior unverified; migration
  unapplied; no configured lint script; visual/browser QA not performed.
- **M1.6.3:** implementation complete, pending broader independent acceptance. F-01 and F-03 are
  accepted at code level; their PostgreSQL/persistence/concurrency and browser/accessibility
  follow-ups remain. F-01 route/client tests were focused 20/20 and full suite 62/62 at that
  checkpoint; the later F-03/F03-05 checkpoint was focused 31/31 and full suite 88/88.
  Invitation delivery configuration, transaction/locking/audit persistence, browser behavior,
  pagination, and lazy-expiry limitations remain as recorded in the report.
- **M1.6.4:** implementation complete, pending independent review; explicit publication consent,
  allowlisted public profile/opportunity projections, and regression evidence are recorded in its
  report. Migration and browser verification remain outstanding.
- **M1.6.5:** implementation complete, pending independent review; bounded public-only directory
  search, pagination, sorting, filters, and rate-limit evidence are recorded in its report.
- **M1.6.6:** implementation complete, pending independent review; evidence submission and platform
  review separation are documented. Migration 0008 remains unapplied; database and browser behavior
  remain unverified.
- **M1.6.7:** implementation complete, pending broader independent acceptance; F-02 is accepted at
  code level. The latest F-02 checkpoint was focused 37/37 and full suite 74/74; earlier 34/34 and
  71/71 counts are historical only. The later F-03/F03-05 checkpoint reported full suite 88/88 in
  the M1.6.3 report. Organization-scoped APIs, public attribution projections, role/author checks,
  and moderation controls are documented. PostgreSQL and browser behavior remain unverified.
- **M1.6.8:** security review finding was fixed and regression-tested, but the acceptance gate is
  **Blocked** pending independent review of the remediation, PostgreSQL-backed verification, and
  browser/accessibility QA; see the dedicated report.

## 6. Deferred database, migration, and deployment work

- No database writes, external database access, migration applications, or deployments are
  authorized by this tracker.
- M0 baseline migration and M1.4/M1.5 migrations remain subject to the blockers and follow-ups in
  their reports; their current applied state is not established by this documentation task.
- M1.6.2 generated migration
  [`0005_m1_6_2_organization_profile.sql`](../../migrations/0005_m1_6_2_organization_profile.sql)
  contains six nullable additive organization columns and is unapplied. Its snapshot/journal are
  generated locally; database behavior remains unverified.
- M1.6.3 generated migration
  [`0006_m1_6_3_membership_and_invitations.sql`](../../migrations/0006_m1_6_3_membership_and_invitations.sql)
  remains unapplied; the generated role constraint update and invitation table/indexes are recorded
  in its report.
- M1.6.4 generated migration
  [`0007_m1_6_4_public_organization_pages.sql`](../../migrations/0007_m1_6_4_public_organization_pages.sql)
  adds only the opt-in `public_profile_enabled` organization flag and remains unapplied; PostgreSQL
  behavior is unverified.
- M1.6.6 generated migration
  [`0008_m1_6_6_organization_evidence.sql`](../../migrations/0008_m1_6_6_organization_evidence.sql)
  remains unapplied; evidence lifecycle and expiry schema changes are documented in its report.
- M1.6.7 generated migration
  [`0009_m1_6_7_organization_integrations.sql`](../../migrations/0009_m1_6_7_organization_integrations.sql)
  adds nullable organization foreign keys and scoped-list indexes for events and content. It remains
  unapplied; PostgreSQL behavior is unverified.
- Any future migration must use a verified, isolated target, reviewed additive SQL, an approved
  recovery point, explicit operator authorization, and separate execution. Never use `db:push` as
  an operational shortcut.
- Resolve the M1.1 runtime/deployment discrepancy and verify exact production start configuration
  separately; tracker creation is not deployment approval.

## 7. Decision and change history

| Date | Decision / change | Evidence and status impact |
|---|---|---|
| 2026-11-23 | M0 consolidated completion/security/database readiness report recorded. | Report declares M0 exit **BLOCKED** and records explicit database, recovery, dependency, runtime, and security follow-ups. |
| 2026-11-24 | M1.1–M1.5 reports recorded. | Preserve the supplied statuses: M1.1–M1.3 Accepted; M1.4–M1.5 Accepted with follow-ups. Their source reports retain historical caveats. |
| 2026-12-05 | M1.6.1 implementation report recorded; current baseline marks it Accepted with follow-ups. | In-memory tests and build/typecheck results recorded; PostgreSQL resolver/audit and concurrency follow-ups remain. |
| 2026-12-05 | M1.6.2 implementation report recorded; status set to Implementation complete — pending review. | Five profile tests, twelve M1.6.1 regression tests, full 32-test suite, typecheck, build, and offline migration generation reported; no independent acceptance decision. |
| 2026-12-05 | M1.6.2 implementation-side review performed. | Partial updates, immutable fields, storage/route authorization, frontend behavior, and additive migration were inspected; no concrete defect identified. Independent review/acceptance, database behavior, and browser QA remain outstanding. |
| 2026-12-05 | M1.6.3 implementation completed and documented; status set to Implementation complete — pending review. | Focused organization tests 17 passed; full configured suite 41 passed; typecheck/build/offline migration generation and `git diff --check` passed. The current master-execution request explicitly authorized continuing beyond the prior tracker instruction to stop before M1.6.3; no acceptance or migration application is implied. |
| 2026-12-05 | M1.6.4 public organization pages implemented and reported; status set to Implementation complete — pending review. | Focused tests 8 passed; full suite 44 passed; typecheck/build/offline migration generation and `git diff --check` passed. Migration remains unapplied; independent review, PostgreSQL, and browser verification remain outstanding. |
| 2026-12-05 | M1.6.5 organization directory implemented and reported; status set to Implementation complete — pending review. | Focused public-directory tests 4 passed; full suite 45 passed; typecheck/build/schema drift check and `git diff --check` passed. No migration was generated; PostgreSQL and browser verification remain outstanding. |
| 2026-12-05 | M1.6.6 evidence submission and trust review work started. | Inspection is underway; no evidence workflow is accepted or complete yet. |
| 2026-12-05 | M1.6.6 evidence workflow implementation completed and documented. | Focused evidence/profile tests 9 passed; full suite 50 passed; typecheck/build and offline migration generation/drift checks passed. Migration 0008 remains unapplied; review, PostgreSQL, and browser validation remain outstanding. |
| 2026-12-05 | M1.6.7 organization event/content integration implementation completed and documented; M1.6.8 review finding remediated. | Focused integration/URL tests 5 passed; full suite 55 passed; typecheck/build, offline migration generation/drift check, and `git diff --check` passed. The medium unsafe-link finding was fixed. Migration 0009 remains unapplied; independent review, PostgreSQL, and browser validation remain outstanding. |
| 2026-12-05 | M1.6.8 security review and M1.13 claims cleanup recorded. | Read-only review found one medium unsafe-link issue; HTTPS validation/render guards and tests remediate it, but the reviewer has not reviewed the patch. Creator achievement/metric fallbacks were removed; dashboard counts now show unavailable on API errors; newest-first course lists and product tagline were made accurate. Final full checks are pending. M1.6.8 and M1 remain blocked pending review, PostgreSQL, and browser/accessibility evidence. |
| 2026-12-05 | F-01 invitation-list response contract corrected. | The route returns the storage `{ invitations, hasMore }` object directly, and the frontend validates the flat response. At that checkpoint, focused membership/authorization/client tests 20 passed and full suite 62 passed. Independent review later accepted F-01 at code level; PostgreSQL/browser follow-ups remain, and M1.6.3 remains pending broader phase acceptance. |
| 2026-12-05 | F-02 organization workspace discoverability corrected. | Event/content permissions are included in the minimal organization-list projection, dashboard actions are permission-aware, the shared workspace and scoped forms enforce relevant capabilities, and API routes remain authorization-protected. The initial focused 34/full 71 counts below are historical. The latest F-02 checkpoint is focused 37/full 74; its production-path query-construction adapter is not PostgreSQL execution. Independent review accepted F-02 at code level; PostgreSQL/browser follow-ups remain, and M1.6.7 remains pending broader phase acceptance. |
| 2026-12-05 | F-02 final membership-eligibility correction completed. | The employer workspace list now admits only active roles with at least one of the five centrally modeled management permissions; ordinary members remain permissionless and are excluded. The query-construction test covers ordinary member, inactive/revoked manager, event-only, content-only, recruiter, owner/admin, authenticated-user scope, and response privacy. Shared contribution panel gates/destinations remain tested. PostgreSQL/browser verification was not performed. F-02 is subsequently accepted at code level; M1.6.3/M1.6.7 remain pending broader independent acceptance. |
| 2026-12-05 | F-03 automatic invitation-expiry audit attribution corrected. | All lazy expiry paths now record `actorType: system` with a null user ID; human revocation remains attributed to the authenticated user. Added actor-integrity constraint and migration 0010 (generated offline, not applied), route actor-input tests, tenant/idempotency/transaction-adapter tests, and simulated race tests. Initial focused tests 28 passed; full suite 85 passed. PostgreSQL concurrency/persistence remains unverified; no database access or writes occurred. |
| 2026-12-05 | F03-05 invitation expiry-boundary correction completed. | Acceptance and manual-revocation conditional updates require `expiresAt > transitionAt`; expired transition failures use organization-scoped system expiry. The adapter evaluates compiled Drizzle cutoff predicates. Focused tests 31 passed; full suite 88 passed; check/build/diff checks passed. Independent review accepted F-03 at code level; PostgreSQL persistence/concurrency and browser follow-ups remain. M1.6.3 remains pending broader phase acceptance. |
| 2026-12-05 | Independent code-level review decisions reconciled for F-01, F-02 and F-03. | All three corrections are accepted at code level only. M1.6.3 and M1.6.7 remain pending broader independent phase acceptance. PostgreSQL/persistence/concurrency and browser/accessibility follow-ups remain open; migrations 0005–0010 are documented generated offline and unapplied, but actual database migration state is unverified. |
| 2026-12-05 | Created this master tracker. | Preserves all required phase/subphase identifiers and statuses; records old M0 report’s conflicting BLOCKED assessment for reconciliation rather than silently overwriting history. |

No prior accepted status is changed by this tracker. Future changes require a dated decision, evidence,
and explanation; acceptance requires explicit independent review and decision.

## 8. Next authorized action

The F-01/F-02/F-03 corrections are accepted at code level; do not treat these decisions as M1.6.3
or M1.6.7 phase acceptance. The next authorized action is to obtain broader independent reviews and
explicit phase decisions for M1.6.2–M1.6.7, then arrange an explicitly authorized isolated
PostgreSQL test environment for permission resolution, transaction/locking/concurrency, persisted
audit, and migration/FK/index verification, including migration 0010. Complete browser visual,
responsive, keyboard, screen-reader/accessibility, and interaction verification. Reconcile
M1.4/M1.5 and historical M0 runtime/database/recovery/security follow-ups and obtain review of the
M1.6.8 unsafe-link remediation. Preserve M1.6.1 as **Accepted with follow-ups**. M1, M1.6, and
M1.6.8 remain **Blocked** until their gates pass. Migrations 0005–0010 are documented as generated
offline and unapplied in this worktree; actual database migration state is not independently
verified. No database or deployment operation is authorized by this tracker.

## Change-control note

This tracker reflects the ongoing M1 foundation execution, including preserved M1.6.1/M1.6.2 work
and completed implementations M1.6.3–M1.6.7 pending review. Migrations were generated offline only.
No database writes or external database access, migration applications, deployments, commits, or
pushes occurred.
