# CyberConnect M0 Consolidated Completion Report

## A. Executive summary

This report records the M0.4 authentication/security work and the M0.5.3/M0.5.4 recovery and schema-readiness work. The application code and an offline initial migration were updated; no database, Neon branch, backup, restore, production deployment, or Git history was modified.

**M0 exit assessment: BLOCKED.** The application type-checks and builds, eight focused security tests pass, and the initial schema migration is generated and repeatable. However, the current environment has no `DATABASE_URL`, so the target project/branch, live schema, session persistence, database-backed OTP behavior, migration application, independent backup, and restore drill could not be verified. A production dependency audit also still reports a high-severity Zod advisory. The source changes are not evidence of live database readiness or production deployment.

### Completed in source

- Removed the Replit OIDC startup path; local email/password authentication remains.
- Added PostgreSQL-backed Express sessions, secret checks, login/logout lifecycle hardening, fresh database user/role lookup, same-origin request checks, and server-side role/ownership guards.
- Reworked OTP registration to use persistent hashed state, bounded attempts, hashed rate-limit subjects, expiry, resend controls, and atomic consumption.
- Added guarded initial-administrator provisioning without defaults, credential logging, or overwriting an existing administrator.
- Selected the singular `session` table and added OTP/rate-limit tables to the Drizzle schema.
- Generated a versioned initial migration for the 19-table schema. It has not been applied.
- Removed the tracked `cookies.txt` artifact from the worktree without rewriting history.
- Added focused tests and closed two additional authorization gaps found during review: pending/unpublished content detail/search visibility, and cross-user dashboard-session time updates.
- News submissions now default to unpublished; only administrators can explicitly publish, and the admin news list includes drafts for review.

### Blocked or pending

- No Neon identity or live catalog verification was possible in this environment.
- No migration, backup, restore, or administrator-provisioning command was executed against a database.
- DB integration tests for sessions and OTP expiry/replay/concurrency are pending.
- The production-only dependency audit reports one high-severity advisory affecting Zod 3; switching to Zod 4 was not retained because it broke existing type compatibility.
- Current behavior was built and smoke-tested with Node 24.22.2. Node 20.18 compatibility was not directly tested.

## B. M0.4 security remediation matrix

| Area | Original condition / evidence | Change implemented | Verification | Residual risk / status |
|---|---|---|---|---|
| Render-compatible startup | Startup previously initialized a Replit-specific OIDC path and bundled development Vite setup into the production entry point. | Removed the active Replit auth module and startup call. Production static serving is isolated from Vite; Vite is dynamically loaded only in development. Existing local email/password endpoints and response shape are retained. | Temporary production bundle started without setting `REPLIT_DOMAINS`; loopback `GET /` returned 200. Targeted static-import search found no Vite or Replit-auth imports in the production bundle. | Source-level and Node 24 smoke test only. Node 20.18 and Render itself were not tested. |
| PostgreSQL sessions | MemoryStore was active; session definitions conflicted (`sessions` JSONB versus `session` JSON). | Uses `connect-pg-simple` and one canonical singular `session` table with `sid` PK, JSON `sess`, and `expire timestamp(6)`. Store does not create tables at runtime; expiry index and 15-minute pruning are configured. Sessions are not saved when uninitialized; seven-day cookie lifetime; `httpOnly`, `SameSite=Lax`, and `secure` in production. Production requires a strong external `SESSION_SECRET` and a configured PostgreSQL pool. | Secret validation unit tests pass; generated migration matches the store contract. | No database was available, so persistence, pruning, cookie flags through a real proxy, and session restoration were not integration-tested. Apply the migration only after a human verifies the target. |
| Login/logout and current authorization | Session fixation and stale session roles were possible; duplicate identity endpoints and frontend auth behavior needed reconciliation. | Login regenerates and saves the session before returning success. Logout destroys the server-side session and clears `connect.sid` with matching attributes. One `/api/auth/user` handler returns the sanitized current DB user. Middleware reloads the account for API requests and role checks use that fresh record. Frontend navigation uses the local auth endpoints and backend `redirectTo`. | Type-check and tests pass; role helper tests pass. | No DB-backed session lifecycle test. Password changes do not currently prove that every other existing session is invalidated. |
| CSRF | Cookie-authenticated writes had no consistent origin defense. | All `/api` requests pass through a same-origin guard: safe methods are exempt; mutations require a matching `Origin` or `Referer`, with `null`, absent, and cross-origin sources rejected. Cookie uses `SameSite=Lax`. | Unit tests cover same-origin, referer fallback, cross-origin, source-less, `null`, and safe-method cases. | No browser/HTTP integration test. Non-browser API clients must supply a same-origin header or use a separately designed authentication mechanism. |
| OTP registration | OTP used weak randomness and process memory; password could be held in plaintext; retry/replay and concurrency bounds were insufficient. | Uses `crypto.randomInt`; stores HMAC-SHA256 OTP digests and bcrypt password hashes only. Pending registrations and email/IP rate counters are PostgreSQL-backed. OTPs expire after three minutes, are limited to five failed attempts, and resend uses an atomic 30-second cooldown. Verification locks and consumes the pending row in the same transaction as account creation. Rate-limit keys are HMACed; rows expire and are cleaned up. Email/API failures are logged without OTPs, addresses, or provider credentials. Generic responses avoid unnecessary account-existence disclosure. | Unit tests cover OTP format, normalized/scoped digest behavior, and secret checks. Resend and mail failure paths are source-reviewed. | Expiry, attempt-count, replay, rate-limit, and parallel verification behavior require PostgreSQL integration tests. No Resend call was made; `RESEND_API_KEY` and `RESEND_FROM_EMAIL` remain external configuration. |
| Admin provisioning / fallback | Hardcoded administrator credentials and password logging existed; storage selected memory when DB was absent. | `create-admin.ts` requires explicit environment confirmation, target/host/database matching, credentials, a strong password, an advisory lock, and checks that no administrator or matching account exists. It uses bcrypt cost 12 and does not overwrite existing accounts. No public admin registration exists. Production database initialization fails closed without `DATABASE_URL`; only non-production can use the existing in-memory store. | Standalone type-check passes. The provisioning script was not run. | Existing schema and DB target were unavailable. The founder must apply the approved baseline to the verified development DB before using the script. Existing external credentials were not rotated. |
| Role, ownership, and visibility | Collection routes filtered moderated content, but direct-ID and job-search paths could reveal non-approved rows. Dashboard time updates were not scoped to the owning user in the database implementation. | Detail routes now return 404 for content not public, admin-visible, or owned by the current user. Job search applies the same approval rule and bounds query length. Dashboard-session time writes include `userId` in the update predicate and only update the matching user's profile stats. Existing creator/admin middleware and content owner deletion checks remain server-side. | Added resource visibility tests; `npm test` passes. | No API/database integration test. Other tracking endpoints still need a systematic schema-validation review; see residual risks. |
| Input validation, query safety, uploads | Query/body validation was inconsistent across the application. | Added a 1 MiB JSON/urlencoded request limit; strict integer path-ID parsing; bounded job search; bounded dashboard-session duration. OTP/auth and content creation use existing Zod schemas. Application queries primarily use parameterized Drizzle operations; OTP/admin SQL uses parameter placeholders or fixed SQL. | Type-check and unit tests pass; source review performed. | Not every update/tracking endpoint uses a dedicated schema, and some Zod validation failures in older handlers are returned as 500. There is no multipart upload service; the content editor accepts image/video URL or data-URI strings, so media scheme/size policy and external-link allowlisting remain follow-up work. |
| Logging, secrets, and errors | Sensitive auth/email data could be logged; production secrets/fallbacks needed explicit handling. | OTP/email/session/auth logs avoid request bodies, passwords, OTPs, email values, connection strings, and provider credentials. Production session secrets are validated and are never replaced with a fixed fallback. Generic 5xx responses avoid exposing database details. | Source review; secret tests pass. | Some legacy non-auth routes still log caught error objects. Review production log retention/access and sanitize remaining legacy errors before handling real user data. |
| Dependency audit | Dependency advisories were present. | Applied compatible lockfile updates with `npm audit fix`; preserved Zod 3 and compatible `drizzle-zod`/resolver versions to maintain the existing TypeScript application. | `npm audit` and `npm audit --omit=dev` rerun; counts below. | Full audit: 8 advisories (6 moderate, 2 high); production-only audit: 1 high. Zod <4.6.6 is affected by GHSA-mrhx-c7xc-m3w5. Force-upgrading to Zod 4 caused widespread existing type errors and was reverted. Keep 1 MiB request limits and plan a separately tested Zod 4 migration. |
| Tracked cookie artifact | `cookies.txt` was tracked; the founder-provided history says it held an expired localhost `connect.sid`. | Deleted the active worktree artifact. No history rewrite, force-push, or secret output was performed. | `git log` metadata confirmed historical commits containing the path; file contents were not displayed. | Git history still retains prior versions. Removal does not rewrite history or prove the underlying session/key was invalidated. Treat it as exposed; founder should confirm expiry/server-side invalidation and separately approve any history cleanup. |

### Additional authorization/source-review findings

- `/api/jobs/:id`, `/api/courses/:id`, `/api/content/:id`, `/api/events/:id`, `/api/news/:id`, and job search now match the corresponding collection visibility rules. Admins may inspect unapproved content; creators may inspect their own; public users receive only published/active approved items.
- New news submissions are unpublished by default. Creator publication attempts are rejected, admins can review drafts and explicitly publish or unpublish them, and non-admins cannot like unpublished news.
- Dashboard `end-session` already included the owning user in its predicate. The time-update path now does the same.
- Admin moderation and announcement routes are guarded by the fresh-user admin role. Creator creation and owner deletion checks are enforced server-side.
- No raw SQL interpolation of user values was found in the reviewed authentication/query paths. Search uses a parameterized `ILIKE`; wildcard characters affect matching but do not alter SQL structure.
- The review did not establish a complete, route-by-route guarantee for every mutation in the 1,462-line route module. Legacy activity, course progress/rating, event attendance, and announcement update inputs should receive focused schema validation before production data is accepted.

## C. M0.5.3 Neon backup and recovery report

### Evidence and limits

- The current process test reported `DATABASE_URL` unset. No connection metadata or live database query was available here, and no credentials were printed or inspected.
- The founder's earlier read-only inspection was reported as database `neondb`, PostgreSQL 18.7, `transaction_read_only = on`, and zero application relation objects. This is historical, founder-provided evidence, not re-verified in this task.
- The founder's screenshot/context reported a Neon project named `cyberconnect`, root/default branch `production`, and a pre-restore branch named `production_old_2026-11-23T21:53:00Z`. This is evidence that a restore operation was performed, not evidence that a full recovery drill was tested.
- The actual configured history window and current project/branch backing any developer `DATABASE_URL` are **unverified**. A branch named `production` is not a safe development target.
- No live DB reads, writes, backups, restores, branch operations, history-window changes, or deployments were performed.

### Neon capability acceptance

| Criterion | Result |
|---|---|
| Instant restore capability confirmed | **Confirmed in official Neon documentation.** Instant restore operates on a root branch, allows preview, and creates a pre-restore backup branch named `<branch_name>_old_<timestamp>`. |
| Actual configured history window confirmed | **Unverified.** Neon documents Free-plan default/maximum retention as 6 hours, capped at 1 GB of history; this does not establish this project's actual setting. The setting was not changed. |
| Automatic pre-restore branch observed | **Founder-reported screenshot evidence only.** Not independently observed in the Console. |
| Independent backup procedure designed | **Yes; design below.** |
| Backup creation tested | **Pending.** No database identity or approval to export data. |
| Restore drill tested | **Pending.** No isolated target was confirmed or created. |

Official references consulted:

- [Neon Backup & restore](https://neon.com/docs/guides/backup-restore) — instant restore, preview, automatic pre-restore branch, and snapshots. Current docs note that automated snapshot schedules are paid-plan functionality and snapshot storage is billed; no paid Neon feature is required by this plan.
- [Neon History window](https://neon.com/docs/postgres/backup-restore/history-window) — Free-plan default and maximum: 6 hours, capped at 1 GB. Actual project setting must be checked in Console.
- [Neon Branching](https://neon.com/docs/introduction/branching) — branches are isolated copy-on-write environments and can be created from past states within the history window.
- [PostgreSQL `pg_dump`](https://www.postgresql.org/docs/current/app-pgdump.html) — consistent logical export and custom archive format; restore uses `pg_restore`. PostgreSQL warns that restoring an archive executes source-superuser-controlled code, so only restore trusted backups.

### Independent backup design (not executed)

1. Use a least-privilege PostgreSQL backup role and an explicitly verified production project/branch. Use TLS certificate verification; do not put connection strings on command lines, in shell history, reports, or logs.
2. Produce a custom-format archive (`pg_dump --format=custom`) and include schema, data, and sequence state. Use secure environment/secret injection rather than inline credentials.
3. Encrypt the archive before leaving the backup host (for example with an approved `age`/OpenPGP key). Keep encryption keys separately from the archive and outside the Neon project.
4. Store encrypted archives in an existing founder-controlled private location outside the Neon project/account boundary where possible. Restrict access to named operators, require MFA, log access, and do not add a new paid service without separate approval.
5. Proposed starting retention, subject to legal/compliance review: 7 daily, 4 weekly, and 12 monthly encrypted generations. Expiry/deletion must be documented and approved; retain checksums, timestamps, tool versions, source identity, and a non-secret manifest.
6. Schedule only through an already-approved secure automation host/CI facility. If none exists, keep backup scheduling as a founder decision rather than introducing a new paid service. Alert on failures without including credentials or PII.
7. Verify each archive with a checksum and `pg_restore --list`. Periodically restore to a newly confirmed isolated development database using `pg_restore --exit-on-error --no-owner --no-acl`; do not use destructive cleanup flags on a populated target.
8. Test application startup and schema/constraint integrity on the isolated target. Do not copy the resulting archive into this workspace or attach it to tickets.

Backup creation and restore remain pending until the database target, backup destination, encryption-key custody, retention, and authorized operator are approved.

### Recovery runbook

**Authorization.** The founder/data owner authorizes a recovery and identifies the business recovery point. A designated database operator executes it; for a production root-branch reset, use a second-person confirmation of project, branch, and timestamp. Record any emergency exception.

**Identify the target.** In Neon Console, confirm project ID (not just display name), region, exact branch ID/name, root/child status, endpoint hostname, and database name. Compare these with the environment's expected target and host. Re-check the app secret scope before any command. The code guard checks `DATABASE_TARGET`, `NODE_ENV`, and exact host; it is an operational guardrail, not proof of Neon project ownership or branch identity.

**Scenarios.**

- Accidental row/table change: inspect the affected historical state using Neon preview/read-only query first; restore a separate branch or isolated target when possible.
- Bad migration/schema deployment: stop further writes/deploys, preserve the current state, inspect the pre-change schema, and restore a verified backup into an isolated target before any production cutover.
- Application bug/corruption: pause the offending writer, identify first bad write from logs/metadata, preview candidate recovery points, and quantify expected data loss before authorization.
- Lost/deleted project or unavailable branch: use Neon project recovery/support only after verifying ownership and the organization's support process; project-deletion recovery is distinct from branch PITR.
- Suspected credential/session compromise: rotate affected credentials through the approved secret process; changing database data is not a substitute for credential rotation.

**Inspect history safely.** Prefer Neon restore-page preview/table browsing, read-only SQL, and schema comparison. Do not export user records to diagnose a recovery if counts, object metadata, or a few approved synthetic checks are sufficient. Any SQL inspection must use a read-only transaction and a verified target.

**Recover without overwriting the wrong branch.** Capture the current-state branch/backup first using the approved Neon Console workflow. Preview the selected point. Prefer restoring to a new isolated branch/target and validating it before cutover. If the root branch must be reset, require explicit second-person confirmation of project ID, root branch ID, and timestamp immediately before the action. Never rely on a display name alone. Do not delete the automatic `_old_` branch until the recovery is accepted and retention is approved.

**Restore an independent archive.** Verify archive checksum and encryption before decrypting in a restricted temporary location. Restore only into an empty, isolated, verified development target. Use `pg_restore` with `--exit-on-error`, `--no-owner`, and `--no-acl`; do not use `--clean` against an unknown/populated database. Review warnings and archive provenance. After a successful drill, securely remove temporary plaintext according to the approved handling policy.

**Post-recovery verification.** Confirm database/branch identity, expected schema and migration ledger, required tables/FKs/indexes, sequence state, and absence of unexpected objects. Run application checks and safe login/role/content smoke tests using synthetic accounts. Compare approved aggregate counts; do not dump personal records. Rotate session secret if restored session rows could revive old sessions. Confirm application logs, error rates, and write behavior before authorized cutover.

**Recovery record.** Record approver/operator, incident/ticket, project and branch IDs, recovery-point time and timezone, source backup/branch, checksums, commands/UI actions, warnings, verification results, estimated data loss, cutover approval, credential rotations, and follow-up actions. Never record secrets or exported personal data.

## D. M0.5.4 database schema report

### Source and canonical schema

- Source of truth is [shared/schema.ts](../../shared/schema.ts), database connection setup [server/db.ts](../../server/db.ts), migration config [drizzle.config.ts](../../drizzle.config.ts), and storage/query paths [server/storage.ts](../../server/storage.ts).
- The baseline has **19 tables**: the prior application tables plus `session`, `pending_registrations`, and `auth_rate_limits`.
- The prior competing plural `sessions` definition was removed. The canonical `session` table matches `connect-pg-simple`'s singular table contract: `sid varchar` primary key, `sess json`, `expire timestamp(6)`, and an expiry index. The middleware sets `createTableIfMissing: false`.
- Before this work there were no committed SQL migration files and `db:push` was used. `db:push` was removed; versioned `db:generate` and guarded `db:migrate` scripts are present.
- [0000_m0_initial_baseline.sql](../../migrations/0000_m0_initial_baseline.sql) was generated offline. Drizzle reported 19 tables and a subsequent generation reported “No schema changes.” It is an **initial baseline for a verified empty database**, not a safe patch for an unknown or populated database.
- `DATABASE_URL` was unavailable; the live schema was not independently inspected. If a plural `sessions` table or any application table already exists, do not apply this baseline. Reconcile actual schema and data through a separate reviewed migration; do not rename/drop objects automatically.

Column notation below: `!` means `NOT NULL`, `?` means nullable; `PK`, `UQ`, and `FK` identify primary, unique, and foreign-key constraints. Defaults are shown explicitly. Fields without a stated default have no database default. Most `varchar` columns are unbounded; only lengths shown in the migration are bounded. The migration does not define `ON DELETE CASCADE`; declared foreign keys use PostgreSQL's default `NO ACTION`.

### Table-by-table inventory

#### `session` — proposed M0 authentication capability

- **Columns:** `sid varchar! PK`; `sess json!`; `expire timestamp(6)!`.
- **Relations/constraints/indexes:** No FK; `IDX_session_expire` on `expire`.
- **Sensitivity/retention:** Session payload may contain authentication state. Seven-day application cookie lifetime; expired rows are pruned by the store. No account/user FK exists in the serialized payload.

#### `pending_registrations` — proposed M0 OTP capability

- **Columns:** `email varchar(255)! PK`; `username varchar(30)!`; `password_hash varchar(60)!`; `first_name varchar(50)!`; `last_name varchar(50)!`; `role varchar(16)!`; `otp_hash varchar(64)!`; `expires_at timestamptz!`; `attempt_count integer! DEFAULT 0`; `resend_available_at timestamptz!`; `created_at timestamptz! DEFAULT now()`.
- **Relations/constraints/indexes:** Unique index on `username`; expiry index on `expires_at`; no FK to `users` because this is pre-account state.
- **Sensitivity/retention:** Email/name plus bcrypt and HMAC digests; no plaintext password or OTP is stored. OTP lifetime is three minutes; expiry cleanup is scheduled. Rate-limit and resend windows are code-enforced rather than database checks.

#### `auth_rate_limits` — proposed M0 authentication capability

- **Columns:** `key_hash varchar(64)! PK`; `window_started_at timestamptz!`; `attempt_count integer!`; `expires_at timestamptz!`.
- **Relations/constraints/indexes:** Expiry index; no FK.
- **Sensitivity/retention:** HMACed email/IP subjects, not raw email/IP. Rows expire after their rate window and are periodically deleted.

#### `users` — existing account capability

- **Columns:** `id varchar! PK DEFAULT gen_random_uuid()`; `email varchar?`; `username varchar?`; `password varchar?`; `first_name varchar?`; `last_name varchar?`; `profile_image_url varchar?`; `role varchar? DEFAULT 'user'`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** Unique constraints on `email` and `username`; referenced by the user FKs listed below. Nullable unique columns allow multiple `NULL` values.
- **Sensitivity/retention:** Account identifiers, names, profile URL, role, and password hash. No account-retention/deletion policy is represented in the schema. Password should contain only the bcrypt hash; schema type itself does not enforce that.

#### `jobs` — existing job-board capability

- **Columns:** `id serial PK`; `title varchar!`; `company varchar!`; `location varchar!`; `salary varchar?`; `type varchar!`; `work_type varchar!`; `level varchar!`; `description text!`; `requirements text!`; `company_logo varchar?`; `poster_id varchar? FK users`; `status varchar! DEFAULT 'pending'`; `rejection_reason text?`; `moderated_by varchar? FK users`; `moderated_at timestamp?`; `external_link varchar?`; `is_active boolean? DEFAULT true`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FKs to `users` for poster and moderator; no secondary index on either FK or moderation status.
- **Sensitivity/retention:** Public/business listing data and creator/moderation identifiers. No retention or soft-delete purge policy is encoded; delete is currently a soft-disable.

#### `courses` — existing course capability

- **Columns:** `id serial PK`; `title varchar!`; `description text!`; `instructor_id varchar? FK users`; `price numeric(10,2)?`; `is_free boolean? DEFAULT false`; `duration integer?`; `level varchar!`; `category varchar!`; `image_url varchar?`; `rating numeric(3,2)?`; `enrollment_count integer? DEFAULT 0`; `status varchar! DEFAULT 'pending'`; `rejection_reason text?`; `moderated_by varchar? FK users`; `moderated_at timestamp?`; `external_link varchar?`; `is_published boolean? DEFAULT false`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FKs to `users` for instructor and moderator; no secondary indexes on those FKs or status.
- **Sensitivity/retention:** Public course metadata, creator/moderation identifiers, and engagement aggregates. No retention policy is encoded.

#### `content` — existing articles/creator-content capability

- **Columns:** `id serial PK`; `title varchar!`; `description text!`; `author_id varchar? FK users`; `type varchar!`; `promotion_url varchar?`; `category varchar!`; `content text?`; `image_url varchar?`; `video_url varchar?`; `views integer? DEFAULT 0`; `likes integer? DEFAULT 0`; `status varchar! DEFAULT 'pending'`; `rejection_reason text?`; `moderated_by varchar? FK users`; `moderated_at timestamp?`; `external_link varchar?`; `is_published boolean? DEFAULT false`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FKs to `users` for author and moderator; no secondary indexes on those FKs or moderation status.
- **Sensitivity/retention:** User-generated content and author/moderation metadata. Content can contain user-controlled text/URLs; retention and media URL policy are not represented.

#### `events` — existing event capability

- **Columns:** `id serial PK`; `title varchar!`; `description text!`; `type varchar!`; `location varchar?`; `start_date timestamp!`; `end_date timestamp!`; `prize_pool varchar?`; `registration_url varchar?`; `image_url varchar?`; `organizer_id varchar? FK users`; `participant_count integer? DEFAULT 0`; `status varchar! DEFAULT 'pending'`; `rejection_reason text?`; `moderated_by varchar? FK users`; `moderated_at timestamp?`; `is_active boolean? DEFAULT true`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FKs to `users` for organizer and moderator; no secondary indexes on these FKs or status.
- **Sensitivity/retention:** Public event metadata and organizer/moderation identifiers. Timestamp columns have no timezone; event retention is not defined.

#### `news` — existing news capability

- **Columns:** `id serial PK`; `title varchar!`; `description text!`; `content text!`; `category varchar!`; `image_url varchar?`; `author varchar?`; `source_url varchar?`; `external_link varchar?`; `is_breaking boolean? DEFAULT false`; `views integer? DEFAULT 0`; `likes integer? DEFAULT 0`; `is_published boolean? DEFAULT false`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** No FK for the free-form `author`; no secondary indexes.
- **Sensitivity/retention:** Public editorial content and URLs. No content-retention policy is encoded.

#### `profile_stats` — existing account analytics capability

- **Columns:** `id serial PK`; `user_id varchar! FK users UQ`; `profile_views integer? DEFAULT 0`; `total_time_minutes integer? DEFAULT 0`; `jobs_applied integer? DEFAULT 0`; `jobs_saved integer? DEFAULT 0`; `courses_enrolled integer? DEFAULT 0`; `courses_completed integer? DEFAULT 0`; `events_registered integer? DEFAULT 0`; `events_attended integer? DEFAULT 0`; `content_viewed integer? DEFAULT 0`; `content_liked integer? DEFAULT 0`; `total_views integer? DEFAULT 0`; `total_likes integer? DEFAULT 0`; `total_enrollments integer? DEFAULT 0`; `total_applications integer? DEFAULT 0`; `avg_rating numeric(3,2)? DEFAULT '0.00'`; `followers integer? DEFAULT 0`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** One row per user enforced by unique `user_id`, which also provides a user lookup index.
- **Sensitivity/retention:** Per-user behavioral aggregates. No retention policy or nonnegative/rating constraints are encoded.

#### `registration_stats` — existing admin aggregate capability

- **Columns:** `id serial PK`; `date timestamp? DEFAULT now()`; `user_registrations integer? DEFAULT 0`; `creator_registrations integer? DEFAULT 0`; `total_active_users integer? DEFAULT 0`; `total_active_creators integer? DEFAULT 0`; `created_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** No FK, date uniqueness, or secondary index.
- **Sensitivity/retention:** Aggregate counts; no user-level identifiers in the table. No retention policy; duplicate dates are allowed.

#### `user_activities` — existing activity tracking capability

- **Columns:** `id serial PK`; `user_id varchar! FK users`; `type varchar!`; `action varchar!`; `target_id integer!`; `target_title varchar!`; `target_category varchar?`; `metadata jsonb?`; `created_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FK to `users`; no index on `user_id`. `target_id` is polymorphic across jobs/courses/events/content/news and has no target FK.
- **Sensitivity/retention:** User behavior and arbitrary JSON metadata can be sensitive. No retention limit or metadata shape constraint is encoded.

#### `saved_jobs` — existing saved-job capability

- **Columns:** `id serial PK`; `user_id varchar! FK users`; `job_id integer! FK jobs`; `created_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** Unique `(user_id, job_id)` prevents duplicates; that composite index is not an efficient standalone `job_id` lookup.
- **Sensitivity/retention:** User preference/activity data. No retention policy.

#### `course_enrollments` — existing enrollment capability

- **Columns:** `id serial PK`; `user_id varchar! FK users`; `course_id integer! FK courses`; `enrolled_at timestamp? DEFAULT now()`; `completed_at timestamp?`; `progress integer? DEFAULT 0`; `rating integer?`.
- **Relations/constraints/indexes:** FKs to users/courses; unique `(user_id, course_id)`. No standalone `course_id` index or checks for progress/rating ranges.
- **Sensitivity/retention:** User education/progress data. No retention policy.

#### `event_registrations` — existing registration capability

- **Columns:** `id serial PK`; `user_id varchar! FK users`; `event_id integer! FK events`; `registered_at timestamp? DEFAULT now()`; `attended_at timestamp?`; `rating integer?`.
- **Relations/constraints/indexes:** FKs to users/events; unique `(user_id, event_id)`. No standalone `event_id` index or rating range check.
- **Sensitivity/retention:** User event attendance data. No retention policy.

#### `dashboard_sessions` — existing time/page analytics capability, not auth sessions

- **Columns:** `id serial PK`; `user_id varchar! FK users`; `session_start timestamp? DEFAULT now()`; `session_end timestamp?`; `time_spent_minutes integer? DEFAULT 0`; `page varchar!`; `created_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FK to users; no index on `user_id`.
- **Sensitivity/retention:** User navigation/time behavior. No retention policy or duration checks.

#### `moderation_actions` — existing moderation audit capability

- **Columns:** `id serial PK`; `content_type varchar!`; `content_id integer!`; `content_title varchar!`; `previous_status varchar!`; `new_status varchar!`; `moderator_id varchar! FK users`; `rejection_reason text?`; `created_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FK to moderator; no secondary index. `(content_type, content_id)` is polymorphic and has no FK.
- **Sensitivity/retention:** Admin action history and possibly rejection details. No immutable/audit retention rule is encoded.

#### `announcements` — existing announcement capability

- **Columns:** `id serial PK`; `title varchar!`; `message text!`; `image_url varchar?`; `video_url varchar?`; `link_url varchar?`; `link_text varchar?`; `type varchar!`; `style varchar!`; `priority varchar! DEFAULT 'info'`; `target_audience varchar!`; `target_user_ids text[]?`; `target_roles text[]?`; `target_tags text[]?`; `target_batches text[]?`; `status varchar! DEFAULT 'active'`; `display_order integer? DEFAULT 0`; `start_date timestamp? DEFAULT now()`; `end_date timestamp?`; `view_count integer? DEFAULT 0`; `click_count integer? DEFAULT 0`; `dismiss_count integer? DEFAULT 0`; `created_by varchar! FK users`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FK to `users` for creator; no secondary indexes on creator/status/time. `target_user_ids` is a text array, not FK-backed.
- **Sensitivity/retention:** Announcement targeting can contain user identifiers and role/tag segments. No target-array integrity or expiry/retention policy is encoded.

#### `announcement_interactions` — existing announcement analytics capability

- **Columns:** `id serial PK`; `user_id varchar! FK users`; `announcement_id integer! FK announcements`; `is_dismissed boolean? DEFAULT false`; `is_viewed boolean? DEFAULT false`; `is_clicked boolean? DEFAULT false`; `viewed_at timestamp?`; `dismissed_at timestamp?`; `clicked_at timestamp?`; `created_at timestamp? DEFAULT now()`; `updated_at timestamp? DEFAULT now()`.
- **Relations/constraints/indexes:** FKs to users/announcements; unique `(user_id, announcement_id)`. No standalone `announcement_id` index.
- **Sensitivity/retention:** User-level engagement data. No retention policy.

### Cross-schema findings and recommendations

- **Foreign keys:** 21 declared FK relationships. `user_activities.target_id`, `moderation_actions.content_id`, `news.author`, and `announcements.target_user_ids` are references without database integrity guarantees. Do not retrofit polymorphic FKs without choosing a reviewed representation.
- **Indexes:** PK/unique indexes exist for identity and association deduplication; expiry indexes exist for session/OTP/rate state. Many FK columns lack indexes, including creator/moderator references, activity/dashboard user IDs, and reverse-side association lookups. Add only query-backed indexes in a follow-up migration after reviewing `EXPLAIN` plans; FK indexes are not created automatically by PostgreSQL.
- **Constraints:** No SQL `CHECK` constraints are present for role/status enums, progress 0–100, ratings, nonnegative counters/prices, event time ordering, attempt counts, or announcement windows. Application validation is not a substitute for DB invariants on critical values.
- **Types:** IDs are mostly `varchar` with UUID-shaped values while content IDs use serial/integer. `users.id` defaults to `gen_random_uuid()` stored in `varchar`; this works by PostgreSQL coercion but a native UUID migration would require compatibility planning. Prices/ratings use numeric appropriately; rating/counter bounds are missing.
- **Timestamps:** Only OTP/rate-limit timestamps and `pending_registrations.created_at` are timezone-aware. Most other timestamps are `timestamp without time zone`; event start/end values are especially ambiguous. Defaults are often nullable (`DEFAULT now()` does not imply `NOT NULL`), and `updated_at DEFAULT now()` is not an automatic update trigger.
- **Uniqueness:** Association duplicates are prevented for saves, enrollments, event registrations, and announcement interactions. Registration stats lack date uniqueness. User email/username uniqueness is case-sensitive and nullable; account normalization is application-level.
- **Deletion behavior:** FKs use `NO ACTION`, not cascades. This avoids silent dependent-row deletion but can block user/content deletion. Several content deletes are soft-disables. No global user-erasure/retention workflow is represented.
- **Sensitive data minimization:** Account identifiers, profile images, content, user behavior, announcement targets, and activity JSON are stored. No plaintext OTP/password is part of the pending registration design. Define retention/access policies for activity/session analytics and minimize unbounded metadata.

### Migration strategy and verification

1. **Identity gate:** confirm project ID, exact branch ID, endpoint host, database name, `NODE_ENV`, `DATABASE_TARGET`, and `DATABASE_EXPECTED_HOST` in Neon Console and the secret manager. The repository guard checks target and host; it cannot prove the Neon account/project from a display name.
2. **Before any schema change:** export/retain an approved backup and capture a read-only object inventory. If the target is not independently confirmed empty, stop and prepare a reconciled migration instead of using the baseline.
3. **Empty development baseline:** review and apply `0000_m0_initial_baseline.sql` only to a separately verified empty development database. It creates all current app tables and auth support in one versioned migration. It has not been executed.
4. **Application cutover:** configure session/OTP secrets and Resend variables; provision one initial admin only after schema and target verification. Smoke-test using synthetic accounts.
5. **Follow-up schema changes:** add query-backed FK indexes and any agreed checks/retention changes as separate reviewed migrations. Never use `db:push` as an operational shortcut.
6. **Rollback:** there is no generated down migration. Prefer restoring a pre-migration backup into an isolated target and validating it. For a partially applied/incorrect schema, create a reviewed compensating migration; do not drop tables, truncate, or restore over an unknown branch.

Safe, read-only post-migration checks (run only after confirming the development target; these were not run here):

```sql
BEGIN READ ONLY;
SELECT current_database(), current_user, current_schema(),
       current_setting('transaction_read_only');

SELECT n.nspname, c.relkind, count(*)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname NOT IN ('pg_catalog', 'information_schema')
  AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
GROUP BY n.nspname, c.relkind
ORDER BY n.nspname, c.relkind;

SELECT conrelid::regclass AS table_name, contype, count(*)
FROM pg_constraint
WHERE connamespace = current_schema()::regnamespace
GROUP BY conrelid, contype
ORDER BY table_name, contype;

SELECT tablename, indexname, indexdef
FROM pg_indexes
WHERE schemaname = current_schema()
ORDER BY tablename, indexname;
COMMIT;
```

Compare object counts, columns/nullability/defaults, FK/unique/check constraints, indexes, and migration ledger against the reviewed baseline. Do not select or export account rows for routine verification.

### Development/production separation

- Runtime reads `DATABASE_URL`; provide a distinct secret per environment, never a shared `.env` or Codespaces secret copied from production.
- Set `DATABASE_TARGET=development` locally/Codespaces and `DATABASE_TARGET=production` only in the intended production service. Set `DATABASE_EXPECTED_HOST` to the exact endpoint host for that environment. The app and migration config reject a missing/mismatched target/host.
- Use separate Neon projects for development and production when feasible; if branches are used, verify project ID, branch ID, and endpoint in Console each time. Do not infer safety from a branch named `development`, `production`, or `production_old`.
- Never set production `DATABASE_URL` in the development environment. The current environment had no `DATABASE_URL`, so no endpoint could be evaluated.
- Keep `SESSION_SECRET`, `OTP_HASH_SECRET`, Resend variables, database credentials, and admin provisioning values in environment-scoped secret storage. Do not echo them, pass them as command-line literals, or place them in reports.

## E. Files changed

The worktree already contained user changes when this task began. Those edits were preserved; this list describes the current worktree, not a claim that every listed client edit originated in this task.

### Added

- [docs/audits/M0_CONSOLIDATED_COMPLETION_REPORT.md](./M0_CONSOLIDATED_COMPLETION_REPORT.md) — this report.
- [migrations/0000_m0_initial_baseline.sql](../../migrations/0000_m0_initial_baseline.sql), [migrations/meta/0000_snapshot.json](../../migrations/meta/0000_snapshot.json), [migrations/meta/_journal.json](../../migrations/meta/_journal.json) — generated offline baseline and Drizzle metadata.
- [server/auth-middleware.ts](../../server/auth-middleware.ts) — fresh-account loading, role checks, and resource visibility rule.
- [server/csrf.ts](../../server/csrf.ts) — same-origin write guard.
- [server/log.ts](../../server/log.ts) — shared request logging without response-body logging.
- [server/news-publishing.ts](../../server/news-publishing.ts) — centralized rule requiring administrator authorization for explicit news publication.
- [server/secrets.ts](../../server/secrets.ts) — production secret-strength check.
- [server/security.test.ts](../../server/security.test.ts) — focused CSRF, OTP helper, secret, role, and visibility tests.
- [server/session.ts](../../server/session.ts) — PostgreSQL-backed session configuration.
- [server/static.ts](../../server/static.ts) — production static serving isolated from development Vite.
- [server/types.d.ts](../../server/types.d.ts) — Express session/auth type augmentation.

### Modified

- [client/src/components/Header.tsx](../../client/src/components/Header.tsx), [client/src/components/navigation.tsx](../../client/src/components/navigation.tsx), [client/src/hooks/useAuth.ts](../../client/src/hooks/useAuth.ts), [client/src/pages/clean-login.tsx](../../client/src/pages/clean-login.tsx) — local-auth response/navigation consistency; some pre-existing edits were retained.
- [client/src/pages/admin-announcements.tsx](../../client/src/pages/admin-announcements.tsx), [client/src/pages/admin-dashboard.tsx](../../client/src/pages/admin-dashboard.tsx), [client/src/pages/articles.tsx](../../client/src/pages/articles.tsx), [client/src/pages/dashboard.tsx](../../client/src/pages/dashboard.tsx) — pre-existing user edits preserved; admin news UI now exposes drafts and an explicit publish control.
- [create-admin.ts](../../create-admin.ts) — explicit, guarded initial admin provisioning.
- [drizzle.config.ts](../../drizzle.config.ts) — migration identity guard and versioned migration output.
- [package.json](../../package.json), [package-lock.json](../../package-lock.json) — migration/test scripts, dependency cleanup and compatible advisory updates.
- [replit.md](../../replit.md) — operational documentation updated.
- [server/db.ts](../../server/db.ts) — production DB requirement and target guard.
- [server/email.ts](../../server/email.ts) — safe Resend error handling.
- [server/index.ts](../../server/index.ts) — session/CSRF-compatible startup, cleanup scheduling, dev-only Vite import.
- [server/otp.ts](../../server/otp.ts) — persistent OTP and rate-limit workflow.
- [server/platform.ts](../../server/platform.ts) — normalized runtime environment access.
- [server/routes.ts](../../server/routes.ts) — auth lifecycle, CSRF, role/ownership, visibility and input validation; news publication is admin-gated and unpublished likes are blocked.
- [server/storage.ts](../../server/storage.ts) — production database storage, scoped session time update, search visibility, and admin-only inclusion of unpublished news; pre-existing edits were integrated.
- [server/vite.ts](../../server/vite.ts) — development-only Vite path; pre-existing edits were integrated.
- [shared/schema.ts](../../shared/schema.ts) — canonical session and OTP/rate-limit schema, uniqueness/index definitions, and unpublished-by-default news; pre-existing edits were integrated.
- [migrations/0000_m0_initial_baseline.sql](../../migrations/0000_m0_initial_baseline.sql), [migrations/meta/0000_snapshot.json](../../migrations/meta/0000_snapshot.json) — news publication default aligned to `false`; [_journal.json](../../migrations/meta/_journal.json) remains the single initial-baseline entry.

### Removed

- `cookies.txt` — removed from the worktree; prior Git history is unchanged.
- `server/replitAuth.ts` — removed unused Replit OIDC startup integration.

## F. Commands executed and results

| Command/check | Result |
|---|---|
| `git status --short`, `git diff --stat` | Inspected before changes; existing user modifications preserved. |
| `npm install @hookform/resolvers@^3.10.0 drizzle-zod@^0.7.0 --save` | Restored compatible Zod 3 peers after the attempted Zod 4 compatibility experiment. |
| `npm audit fix` | Applied compatible updates; command still exited non-zero because remaining advisories require breaking upgrades or are otherwise unresolved. |
| `npm run check` | **Passed** after compatibility restoration and final route/storage edits. |
| `npx tsc --noEmit --target ES2022 --module ESNext --moduleResolution bundler --esModuleInterop --skipLibCheck --types node create-admin.ts` | **Passed**; standalone admin script is not included in the repository's normal TypeScript project check. |
| `npm test` | **Passed: 8/8** focused unit tests. Test output states `DATABASE_URL` was unset; DB-backed flows were not exercised. |
| `git diff --check` | **Passed** after removing one introduced trailing-space issue. |
| `npm run db:generate` | **Passed**; 19 tables recognized and “No schema changes.” No database connection or migration application. |
| `npm audit` | **Not clean**; 8 advisories (6 moderate, 2 high), including development dependency findings. |
| `npm audit --omit=dev` | **Not clean**; 1 high-severity Zod advisory. Command returned non-zero. |
| `npx vite build --outDir /tmp/tcc-m0-final-build.XQYzBL/client` and `npx esbuild server/index.ts --platform=node --packages=external --bundle --format=esm --outdir=/tmp/tcc-m0-final-build.XQYzBL/server` | **Passed** in a temporary directory. Repository `dist/` was not overwritten. Vite emitted an existing large-client-chunk warning (about 899 kB minified). |
| Isolated `NODE_ENV=production` startup with synthetic loopback-only database URL, expected host, synthetic secret, and no `REPLIT_DOMAINS` assignment; `curl http://127.0.0.1:43128/` | **Passed: HTTP 200.** The pool was configured but no database connection/query was performed; this is not a Neon or persistence test. |
| Targeted static-import search in the production bundle for Vite/Replit auth | **No matches.** An earlier overly broad search for the word `vite` matched the development-only dynamic import string; the targeted static-import check passed. |
| `git log` metadata search for `cookies.txt` / `connect.sid` | Historical path commits found; file contents were not printed. |

An attempted Zod 4 upgrade caused widespread existing schema/form TypeScript incompatibilities and was reverted. No `npm run build` was used because it writes to repository `dist/`; the equivalent client/server build was run in `/tmp`. No `db:push`, migration apply, SQL write, restore, backup, branch operation, commit, push, or deployment was performed.

## G. Outstanding manual actions

1. In Neon Console, confirm project ID, region, exact branch ID, endpoint hostname, database name, root/child status, and actual history-window setting for each environment. Do not use the reported `production` branch for development.
2. Provision an explicitly separate development database/branch and inject only that endpoint as the workspace `DATABASE_URL`; set `DATABASE_TARGET=development` and `DATABASE_EXPECTED_HOST` through the secret manager. Then repeat read-only identity/catalog checks before any migration.
3. Review the initial baseline against the verified development catalog. Apply it only if the database is confirmed empty and the founder separately authorizes that development migration. Do not apply it to production.
4. Provision a strong, independently generated production `SESSION_SECRET`; configure a stable `OTP_HASH_SECRET` (or knowingly use the session secret fallback); configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` without exposing them. Verify Render proxy/TLS behavior and production cookie delivery.
5. After baseline application to the verified target, perform session-table persistence, logout, OTP expiry/replay/rate-limit/concurrency, and CSRF integration tests. Use synthetic accounts and no production customer data.
6. Provision the first administrator only after schema and DB identity are verified. Use the guarded script via protected environment injection and a one-time generated password; confirm the success event and do not share the password in shell history/logs.
7. Approve an independent backup destination, encryption key custody, retention schedule, and automation host. Create the first approved encrypted archive and perform a restore drill into a separate isolated development target.
8. Review/rotate any external account credentials or secrets that may have been used with prior deployments. No credential rotation was performed automatically.
9. Treat the historical `cookies.txt` content as exposed. Confirm that any corresponding server-side session is expired/removed and rotate any related session signing secret if it was reused. Decide separately whether Git-history cleanup is warranted; history rewrite is not authorized by this task.
10. Plan a Zod 4 upgrade with matching `drizzle-zod`/form resolver compatibility and focused tests, or document an approved mitigation/release exception for GHSA-mrhx-c7xc-m3w5. Do not force-upgrade dependencies.
11. Review retention for `user_activities`, `dashboard_sessions`, `profile_stats`, event registrations, and announcement interactions; review remaining legacy route validation and sensitive error logging.
12. Run the exact validation steps under the supported Node 20.18 runtime and on the intended Render configuration before release.

## H. Risk register

| Severity | Likelihood | Impact | Mitigation / evidence | Residual status |
|---|---|---|---|---|
| High | Unknown until target inspection | Applying schema to the wrong project/branch could damage production or create an unintended baseline. | Host/target guards, no live operation, identity runbook. | **Open:** project ID/branch ID and current endpoint are unverified. |
| High | Medium | No tested independent backup/restore path increases recovery time and possible data loss. | Designed encrypted external `pg_dump` process and isolated restore drill. | **Open:** creation and restore test pending. |
| High | Medium | Zod <4.6.6 has a high-severity memory-exhaustion advisory. | 1 MiB HTTP body limit; full Zod 4 major change was not forced because existing types broke. | **Open:** production audit still reports one high advisory. |
| High | Low/unknown | A cookie credential in Git history may be copied/reused if associated server session/signing secret remains valid. | Current tracked artifact removed; no secret printed; no history rewrite. | **Open:** confirm server-side expiry and rotate reused signing secret; history remains. |
| Medium | Medium | DB sessions/OTP can fail at runtime if baseline tables/secrets are missing or misconfigured. | Fail-closed production config; generated table schema; explicit founder actions. | **Open:** no database integration test. |
| Medium | Medium | Legacy routes accept weakly validated values and some errors may be over-logged. | Auth/content schemas and body limits; key ownership paths hardened. | **Open:** route-by-route validation/log review is incomplete. |
| Medium | Medium | Timestamp ambiguity, polymorphic references, missing FK indexes/check constraints, and no retention policy can cause inconsistent or slow data operations. | Complete baseline inventory and prioritized follow-up recommendations. | **Open:** no live catalog confirmation or follow-up migration. |
| Low/Medium | Medium | Large client bundle can increase load time. | Temporary production build succeeds. | **Open:** Vite reports an approximately 899 kB minified chunk; code-splitting is outside this security/migration scope. |

## I. M0 exit assessment

**BLOCKED**

Code-level implementation and offline verification are substantially complete, but objective M0 exit criteria requiring a verified development database, applied and validated baseline, persistent-session/OTP integration tests, independent backup creation, and a successful isolated restore drill remain unmet. The current production dependency audit also retains a high-severity Zod advisory. The founder's next step is to identify and provision an explicitly separate development database in Neon Console, provide its endpoint only through the protected development secret store, and then perform the read-only identity/catalog verification before authorizing any migration.

## J. Final pre-migration readiness update

### News publication

- `news.is_published` now defaults to `false` in the Drizzle schema, baseline SQL, and snapshot. The migration journal still contains one PostgreSQL v7 entry for `0000_m0_initial_baseline`.
- Creator submissions are forced to unpublished; a request to publish as a creator is rejected. An administrator may explicitly publish or unpublish through the existing news create/update API and admin UI.
- The admin news list includes unpublished drafts for moderation. Public list/detail responses remain limited to published items; non-admin users cannot like unpublished items.
- Focused unit tests exercise the publication decision and visibility policy. Route behavior was type-checked and source-reviewed, not exercised against a database-backed HTTP integration test.

### Database target and recovery gate

- The current process had no `DATABASE_URL`; the environment probe reported only that it was unset. No hostname, database, role, server version, schema, branch, or live `transaction_read_only` status could be read in this run.
- Previously supplied verification identifies host `ep-aged-field-bekew3nc-pooler.c-9.us-east-2.aws.neon.tech`, database `neondb`, role `neondb_owner`, PostgreSQL 18.7, `public` schema, AWS US East 2, and a read-only transaction. These are historical user-provided facts and were not reconnected or independently re-verified here.
- Whether that endpoint maps to the intended development project and exact branch remains a **manual Neon Console confirmation**. Do not infer this from a branch name.
- Neon documentation describes a Free-plan history-window default/maximum of 6 hours and 1 GB of change history; this project's actual plan and configured window remain unverified. The previously reported `production_old_...` branch is evidence of a past production restore, not a confirmed development pre-migration recovery point.
- No development pre-migration backup, independent archive, or restore drill is verified. The baseline has no down migration. If recovery is required after application, prefer restoring a separately verified pre-migration backup to an isolated target; do not run ad hoc destructive rollback SQL.

### Static migration consistency and latest checks

- Read-only static comparison passed for all 19 baseline tables: table/column inventories, SQL and snapshot column types/nullability/defaults, primary keys, foreign keys, named unique constraints, indexes, the news default, and journal/snapshot version, dialect, and tag agree.
- The baseline remains an unapplied create-only initial baseline intended only for an independently confirmed empty development database. No migration, `db:push`, SQL, database query, backup, restore, branch operation, or deployment was performed in this final review.
- Latest validation: `npm run check` **passed**; `npm test` **passed 8/8** (unit-level only; database-backed behavior was unavailable); `git diff --check` **passed**; client and server bundles built successfully in a temporary directory (with the existing large-client-chunk warning).
- Final migration-readiness verdict: **BLOCKED** until the founder confirms the exact development project/branch and a suitable pre-migration recovery point/backup. After those checks, re-run the read-only identity/catalog inventory and obtain explicit migration authorization.
