# M1.6.5 — Organization Directory and Discovery

## 1. Objective

Provide a useful public directory of organizations that have explicitly published their
organization profiles, with validated name/location search, industry and organization-type
filters, bounded pagination, stable sorting, and safe public result projections.

## 2. Existing implementation inspected

- M1.6.4 added opt-in public organization visibility and a server-side allowlist for public
  organization fields; private organizations return the same not-found response as missing
  organizations.
- Public opportunity and professional discovery patterns use Zod query validation, parameterized
  search, bounded result sizes, and the existing authentication rate-limit store.
- The organization model provides industry, organization type, headquarters city/country, and a
  platform-controlled evidence status.
- There was no organization directory page, search endpoint, directory navigation link, or
  organization-specific discovery rate-limit scope.

## 3. Changes made

- Added public `GET /api/organizations` directory search. It includes only records where
  `public_profile_enabled` is true.
- Added filters for organization name, industry, organization type, headquarters country, and
  headquarters city. Name/location strings are trimmed, bounded, and reject control characters;
  industry and type values must match the canonical profile schema enums.
- Added page-based pagination with `page` capped at 50, `limit` capped at 50, a `limit + 1`
  bounded query to calculate `hasMore`, and no total-count query.
- Added deterministic ordering by organization name and then ID.
- Escaped SQL LIKE wildcard characters and used parameterized Drizzle conditions. Unknown query
  parameters, malformed values, and out-of-range pagination are rejected.
- Added a dedicated organization discovery rate-limit scope capped at 30 requests per subject/IP
  per configured window. Public directory and profile reads are marked `Cache-Control: no-store`.
- Added a responsive directory page with accessible labels, filters, reset/search controls,
  loading/error/empty states, previous/next pagination, public profile links, and evidence status
  labels. Added the directory to public navigation.
- No organization schema changes were required; the M1.6.4 publication flag is reused.

## 4. Files changed

- `server/organization-public-routes.ts` — validated/rate-limited public directory endpoint and
  storage contract.
- `server/opportunity-storage.ts` — bounded public-only query, escaped filters, safe projection,
  and deterministic sort.
- `server/otp.ts` — dedicated organization-directory rate-limit policy.
- `server/organization-public.test.ts` — search/filter/pagination, public-only result,
  validation, stable order, rate-limit, and route tests.
- `shared/schema.ts` — exports the canonical organization industry/type enum values for reuse.
- `client/src/pages/organization-directory.tsx` — functional public directory UI.
- `client/src/App.tsx`, `client/src/lib/route-access.ts` — public directory route access.
- `client/src/components/navigation.tsx` — desktop and mobile public navigation link.
- `docs/roadmap/CYBERCONNECT_MASTER_PROGRESS_TRACKER.md` — current phase status and evidence.

## 5. Data model and migration impact

No schema or membership changes were made for M1.6.5. The directory uses the existing
`public_profile_enabled` flag introduced in M1.6.4. `npm run db:generate` reported **No schema
changes**. Migration `0007` remains unapplied.

## 6. API behavior

`GET /api/organizations` accepts:

- `q` — optional organization-name substring, 2–100 characters after trimming.
- `industry` — optional canonical industry enum.
- `organizationType` — optional canonical organization-type enum.
- `country`, `city` — optional headquarters substring filters, 2–100 characters after trimming.
- `page` — integer from 1 through 50, default 1.
- `limit` — integer from 1 through 50, default 20.

The response contains the allowlisted organization cards, `page`, `limit`, and `hasMore`. It does
not return a total organization count. The API rejects unknown parameters and returns a bounded
400 error for invalid filters, 429 when the discovery limiter is exhausted, and a generic 503
when the limiter is unavailable.

Public result fields are organization ID/name, intentionally published website/overview/industry/
type/headquarters, and evidence status. Memberships, owner email, invitations, audit data,
private settings, candidate information, and logo URLs are not selected.

## 7. Authorization

The directory is unauthenticated by design but returns only organizations whose publication flag
is enabled. Private and missing organizations are excluded by the database predicate. Search
filters cannot override publication visibility. Directory result and public profile detail
routes are rate limited before storage reads. The result projection is separate from authenticated
organization/member/application storage.

## 8. Privacy and audit controls

- Search is restricted to public organization fields and organizations explicitly made public by
  an owner or administrator in M1.6.4.
- No candidate applications, internal notes, membership records, inviter/invitation details,
  audit records, owner email, or private organization settings are read or returned.
- Search terms are parameterized, wildcard-escaped, length-bounded, and reject control
  characters; enum filters cannot add arbitrary SQL predicates.
- Queries are bounded to at most 51 rows per request before trimming to the requested page. Page
  and page-size ceilings bound accessible rows; the endpoint does not expose a total count.
- A dedicated 30-per-window subject/IP limiter reduces bulk enumeration. Public responses are
  non-cacheable so publication withdrawal is not retained by ordinary HTTP caches.
- Evidence status is presented as current platform state, not inferred reputation. No ratings,
  counts, verification inference, or invented directory entries are displayed.

## 9. Frontend behavior

- `/organizations` is linked from desktop and mobile public navigation.
- Search covers organization name; filters cover industry, type, country, and city. Search and
  reset actions are functional and preserve accessible labels and feedback.
- Results are alphabetically sorted, paginated, responsive cards that link to public profile
  pages. Only public profile data is displayed.
- Loading, retryable error, and empty states are present. The UI shows page navigation but no
  fabricated result totals or organization counts.
- No browser/visual automation was available, so interactive, responsive, keyboard, and
  screen-reader QA is not claimed.

## 10. Tests and exact results

- Focused public organization route tests:
  `npx tsx --test server/organization-public.test.ts` — **4 passed, 0 failed**.
- Full configured suite (`npm test`) — **45 passed, 0 failed**.
- Coverage includes public-only search, industry/type/country/city/name filters, deterministic
  pagination behavior, `hasMore`, malformed/unsupported query rejection, bounded page input,
  allowlisted results, private-organization exclusion, and rate limiting before storage access.
- Tests use in-memory route/storage adapters. The generated SQL query, PostgreSQL collation,
  query plan, and DB-backed limiter are not validated against PostgreSQL.

## 11. Build, typecheck, lint, and migration checks

- `npm run check` — **passed**.
- `npm run build` — **passed**; Vite reports a large JavaScript chunk of approximately 1,014 kB.
- `npm run lint` — no lint script is configured in `package.json`.
- `npm run db:generate` — **No schema changes**.
- `git diff --check` — **passed** after the implementation/report/tracker edits.

## 12. Browser verification

No browser automation or interactive browser QA was available in this environment. No visual,
keyboard, or screen-reader verification is claimed. Build and API tests do not substitute for
browser verification.

## 13. Remaining limitations

- Independent review and explicit acceptance are pending.
- PostgreSQL query execution, case/collation behavior, query plans, and the persistent
  rate-limit behavior are unverified; no DB-backed test was run.
- Browser interaction, responsive visual QA, and accessibility review remain outstanding.
- Pagination is capped at page 50 and limit 50; no total count is provided. If directory scale
  grows, a cursor-based strategy and DB-backed performance review may be required.
- Public profile publication consent and profile detail projection remain M1.6.4; evidence review
  status lifecycle remains M1.6.6 scope.
- The build retains the large-client-bundle warning.

## 14. Database and deployment change-control confirmation

No database writes, external database access, migration applications, deployments, commits, or
pushes occurred. No M1.6.5 migration was generated; existing migration `0007` remains unapplied.
