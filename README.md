# Split

A responsive progressive web app for splitting expenses with friends. Built with Next.js 16, Drizzle ORM, and Supabase Postgres.

![Split App](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=flat-square&logo=typescript) ![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-38bdf8?style=flat-square&logo=tailwindcss) ![PWA](https://img.shields.io/badge/PWA-offline--ready-6366f1?style=flat-square)

The [phased product roadmap](plan.md#current-execution-roadmap--1-december-2026)
tracks completed work and the next steps for design polish, unified authentication,
native SwiftUI/Compose apps, offline sync and release validation.

## Features

**Responsive workspace**

- Mobile bottom navigation, a tablet rail from 640px, and a desktop sidebar from 1024px
- Group-card grids, side-by-side expenses/balances on wide screens, and chart grids
- One responsive dialog for creating groups, inviting friends, and recording payments; drafts survive resizing
- Keyboard navigation, visible focus, enabled zoom, reduced motion, and chart data tables

**Core**

- Create groups with a name, description, and accent color
- Invite members via a shareable link or QR code
- Add expenses with equal, percentage, or exact splits
- Settle up with any group member, with support for partial and overpayments
- Real-time balance calculations showing exactly who owes whom

**Expense history**

- Search descriptions literally, including `%`, `_`, and backslashes
- Filter by category, payer, Kolkata date range, and exact amount range
- Sort by date or amount, with 50-row Next/Previous pages and shareable URL state
- Filter the currently loaded page offline; reconnect to search the full history

**Analytics**

- Spending breakdown by category (donut chart)
- Member contribution comparisons (bar chart)
- Outstanding balance over time, including payments and debt from before the selected period
- Period filters: week, month, 6 months, year, all time

**Notifications**

- Get notified when a member joins your group
- Send payment reminders to members who owe you
- Unread badge on the notifications tab

**Progressive Web App**

- Install on any device from the browser
- Add expenses and settle up offline from already loaded screens
- Account-scoped changes persist before sending and sync on reconnect
- Durable server receipts prevent duplicate expenses/payments after retries
- Review, retry, or deliberately discard saved changes in the sync center
- Private account pages are never cached; offline reloads show a public fallback

## Tech Stack

| Layer           | Technology                         |
| --------------- | ---------------------------------- |
| Framework       | Next.js 16 (App Router, Turbopack) |
| Language        | TypeScript 5                       |
| Styling         | Tailwind CSS v4 + shadcn/ui        |
| Database        | Supabase Postgres                  |
| ORM             | Drizzle ORM                        |
| Auth            | NextAuth v5 (Google OAuth)         |
| Charts          | Recharts via shadcn/ui chart       |
| PWA             | Serwist (@serwist/turbopack)       |
| Offline Storage | IndexedDB via idb                  |
| Runtime         | Bun                                |
| Deployment      | Vercel                             |

## Architecture Highlights

**Performance**

- N+1 queries eliminated via batched SQL with `inArray` + `Promise.all`
- Server component caching with Next.js 16 `"use cache"` directive and `cacheTag`
- Cache invalidation via `updateTag` on every mutation
- Query results aggregated in memory instead of per-row round trips

**Account-scoped offline mutations**

- Expense/payment intent and its request ID persist before the first network request
- IndexedDB queues use composite account/request keys and separate waiting, syncing, failed, and paused states
- Auto-flush on reconnect/visibility change; retries reuse the same owner and request ID
- Server transactions commit the ledger write and a unique account/request receipt together
- Changed payloads cannot reuse committed IDs; account/session/membership checks apply on every replay
- Signing out retains pending work, hides account UI across tabs, and clears the active local account

**Auth**

- Google OAuth via NextAuth v5 with Drizzle adapter
- Session stored in Postgres, validated per request
- Protected routes via Next.js proxy (middleware)

## Getting Started

**Prerequisites**

- Bun 1.x
- A Supabase project (for Postgres)
- Google OAuth credentials

**Setup**

Clone the repository:

```bash
git clone https://github.com/EvolutionX-10/split.git
cd split
bun install
```

Create a `.env` file:

```env
DATABASE_URL=your_supabase_session_pooler_url
AUTH_SECRET=your_nextauth_secret
AUTH_GOOGLE_ID=your_google_client_id
AUTH_GOOGLE_SECRET=your_google_client_secret
NEXT_PUBLIC_APP_URL=http://localhost:3000
AUTH_URL=http://localhost:3000
```

Push the database schema:

```bash
bunx drizzle-kit push
```

Start the development server:

```bash
bun dev
```

> Note: The PWA service worker is disabled in development. Run `bun build && bun start` to test offline features.

## Validation

```bash
bun run typecheck
bun run build
```

The action regression suite uses Bun's test runner and **real Postgres**. Session and
Next.js cache boundaries are substituted in the tests; production authentication stays
unchanged. Tests call the expense, settlement, invitation, and notification actions
directly to cover unauthorized callers, invalid splits, payment recording rights,
reminder debt eligibility, and concurrent cooldown enforcement.

Start a disposable local database (the password below is only for this test container):

```bash
docker run --rm --detach --name split-action-tests \
  --publish 127.0.0.1:55432:5432 \
  --env POSTGRES_PASSWORD=split-test-only \
  --env POSTGRES_DB=split_actions_test postgres:17-alpine
docker exec split-action-tests pg_isready -U postgres -d split_actions_test
```

Once Postgres is ready:

```bash
TEST_DATABASE_URL=postgres://postgres:split-test-only@127.0.0.1:55432/split_actions_test bun run test
docker stop split-action-tests
```

The suite requires a local host and a database name ending in `_test`. It creates a
random schema, applies the migrations there, and drops that schema afterward. The test
database user needs permission to create schemas. It never falls back to the app's
`DATABASE_URL`; do not supply a shared or production database. CI runs this suite,
type checking, and the production build with Bun 1.3.14 and Postgres 17.

Server actions now require every payer/split/payment participant to belong to the
group. Any member can log an expense on behalf of another member; only a payment's
sender or recipient can record it. Amounts must be positive and fit `numeric(10, 2)`;
expenses support up to 100 distinct split participants, and exact/percentage inputs
must total the expense/100%. Reminders require a positive current debt between the
sender and recipient and allow one reminder per sender/recipient/group per 24 hours.

Equal and percentage splits now allocate whole paise with the largest-remainder method;
ties use stable participant ID order. The form shows each person's actual saved share,
including zero shares for tiny bills, and exact/percentage inputs show the remaining
amount to allocate. The preview and server use the same pure calculation module.
Expenses with their splits, groups with their owner, and invite memberships with their
join notifications commit together or roll back together. Concurrent joins are serialized.

Run `bun test tests/splits.test.ts` for calculation checks without a database, or
`bun run benchmark:splits` for a local calculation-only p50/p95 report (2–100 people).
The full suite includes seeded property checks, forced-write failures, concurrent joins,
and migration tests in disposable schemas.

Responsive UI validation and screenshots are recorded in
[`docs/audit/2026-11-30/responsive-report.json`](docs/audit/2026-11-30/responsive-report.json).
The report distinguishes Chromium checks from real-device, OAuth, and screen-reader coverage.

### Dates and analytics

Expense entry uses the device timezone shown beside the date field. An untouched default
preserves the original instant, including milliseconds and a repeated daylight-saving
hour. An edited nonexistent clock time is rejected; an edited repeated time uses the
earlier occurrence. Requests must contain a Date or an ISO timestamp with `Z`/an explicit
offset. Offset-free date strings are rejected by the server.

Ledger dates, notification times, and analytics days use **Asia/Kolkata**, shown in the UI.
Week includes today and the preceding six calendar days. Month, 6M, and Year start on the
same calendar day 1/6/12 months earlier, clamped at month end. Spending summaries count
expenses from that start; outstanding balances carry forward earlier active shares and
payments. Payments change debt, not spending. Amount calculations use integer paise.

Future-dated expenses remain included, matching recorded balances, with an explicit
notice and an extended chart end date. Old `isSettled` shares stay excluded from
outstanding debt, matching existing balance semantics; a notice explains that their
earlier settlement timing is not reconstructed. Former payers remain in spending totals.
No historical allocations, dates, or settlement flags are rewritten. Existing expenses
created with the old UTC/local input bug cannot be safely corrected without their original
intent/timezone; review those separately if needed.

Analytics read expenses, shares, and payments in one read-only repeatable-read snapshot.
The current reporting day participates in the cache key, and the action rechecks live
membership before reading a cached result. `bun run benchmark:analytics` compares the old
nested chart lookup with the indexed reducer. These local calculation timings exclude
queries, transport, and rendering; they are not field performance or a CI timing gate.

### Expense search and history

Group expense history uses validated URL filters and 50-row keyset pages rather than
shipping every expense to the browser. Next/Previous/First-page links retain filters;
changing a filter starts a fresh page. Date boundaries use Asia/Kolkata, independent
of the browser timezone. Search text is a literal case-insensitive description match,
not SQL wildcards. Group balances and pending changes remain independent of filters.

Cursors preserve PostgreSQL microseconds and are bound to the account, group and filters.
They are navigation positions, not authorization: every read rechecks current membership.
Concurrent new rows can change counts; use First page to refresh the newest results.

Offline search covers only the current page already in memory, clearly labeled with
its loaded count. It does not search unloaded pages or persist a private search index.
Private-page reloads still show the public offline fallback. Reapply while online to
search the full server history. Cross-group/transaction activity search and complete
account-scoped offline history remain roadmap work.

[`drizzle/0003_expense_history_indexes.sql`](drizzle/0003_expense_history_indexes.sql)
adds group/date/id and group/amount/id indexes. Queries work before this migration;
apply it through your reviewed migration process for indexed paging. Index creation
can block writes on populated tables, so schedule it appropriately for your deployment.
It does not change financial rows. Literal substring matching, filtered counts, and
payer options can still scan matching data; these indexes are not a full-text search engine.

Browser and query-plan evidence is in
[`docs/audit/2026-11-30/search-report.json`](docs/audit/2026-11-30/search-report.json).
The separate [native and authentication proposal](https://github.com/EvolutionX-10/split/pull/7)
plans Swift/Kotlin clients, passwords and passkeys; this feature does not implement them.

### Ledger preflight and membership migration

Before applying the new membership constraint to an existing database, run the read-only
report in [`scripts/audit-ledger.sql`](scripts/audit-ledger.sql). With a PostgreSQL client,
set `AUDIT_DATABASE_URL` explicitly to the intended database and run:

```bash
psql "$AUDIT_DATABASE_URL" --set ON_ERROR_STOP=1 --file scripts/audit-ledger.sql
```

The report lists duplicate memberships (including IDs and roles), missing/duplicate/negative
shares, totals that do not reconcile, and participants outside their recorded group.
Historical membership changes can also explain some membership findings; inspect the
records before deciding on repairs. It runs in a read-only transaction with a statement
timeout and never changes history. Treat report output as private financial data.

Resolve duplicate memberships explicitly, retaining the intended role and join history;
then apply [`drizzle/0001_unique_group_members.sql`](drizzle/0001_unique_group_members.sql)
through your database migration process. The constraint refuses duplicates without
deleting any rows. For installations created with `db:push` and no migration history,
apply the reviewed incremental SQL through your database administration tooling;
do not replay `0000_mighty_skrulls.sql` against an existing database. New installations
can use the current schema as described in setup. No automatic repair or production
migration runs as part of the build. The new join transaction also works before the
constraint is installed, so rollout does not depend on an `ON CONFLICT` target existing.

### Offline queue and receipt rollout

Apply [`drizzle/0002_mutation_receipts.sql`](drizzle/0002_mutation_receipts.sql) through
your migration process **before deploying this version**. It adds an empty receipt
table and does not rewrite existing ledger rows. Builds never run migrations.
Keep receipts: deleting them can allow a delayed retry to write again.

Every new expense/payment request requires `ownerId` and a UUID `mutationId`. The
authenticated user must match the owner. The client writes both to IndexedDB before
its first request; all retries must reuse the same ID and payload. Receipts and ledger
writes share one transaction, with a database lock and composite primary key protecting
concurrent replays. The same ID with different content is rejected. Old clients without
these fields cannot write; reload older tabs when upgrading.

IndexedDB version 2 preserves the original unowned `mutations` store and creates an
account-scoped `ownedMutations` store. Legacy records are not displayed, reassigned, or
sent automatically. Keep the original device for manual recovery: verify the original
account and reconcile against server history before manually re-entering any old work.
An old request may already have committed without a receipt; importing it with a fresh
ID could duplicate it. No automatic recovery or deletion guesses an old record's owner.

Use **Review saved changes** on Profile or the sync banner to retry failed changes or
confirm discarding a local entry. Discarding does not undo a ledger entry that already
committed. Sign-out preserves every account's pending changes; signing back into that
account resumes its queue. Expired sessions pause replay, and changed membership or
invalid/conflicting content requires review. Browser storage must be available to save;
a storage failure keeps the form open and does not send the mutation.

The service worker caches only public static assets and the generic offline fallback.
It removes the previous app's known HTML/RSC/API runtime caches during activation.
Private HTML, RSC, and session responses are never reused across accounts. Loaded forms
still support offline saves, and queued changes survive reload, but loading an account
page while offline shows the public fallback. Full account-scoped offline snapshots
remain future work. Account changes and logout lock stale tabs; a full navigation and
page-hide gate prevent retaining account UI in the previous navigation state.

Run `bun test tests/offline.test.ts` for IndexedDB/queue tests without Postgres. The full
suite also tests real-Postgres receipts, lost-response retries, concurrent writes,
payload conflicts, session/owner/membership boundaries, and rollback.

## Database Schema

```
users           auth accounts, sessions (NextAuth)
groups          name, accent color, invite token
group_members   userId + groupId + role (owner/member)
expenses        amount, category, split type, paid by
expense_splits  per-member owed amount for each expense
settlements     explicit pay-back transactions between members
notifications   member joined, reminders, settlements
mutation_receipts account/request uniqueness, payload hash, committed ledger ID
```

## Project Structure

```
src/
  auth.ts                   NextAuth config + Google provider
  proxy.ts                  Route protection (Next.js middleware)
  sw.ts                     Serwist service worker
  app/
    (auth)/login            Google sign in page
    (app)/
      dashboard             Groups list with balance summaries
      groups/[id]           Group home, members, transactions, analytics
      expenses/new          Add expense form
      notifications         Notification feed
      profile               User profile + sign out
    invite/[token]          Public invite acceptance page
  components/               UI components (cards, drawers, charts, nav)
  db/
    schema/auth.ts          NextAuth tables
    schema/app.ts           App tables + relations
    validators.ts           Zod schemas via drizzle-zod
  lib/
    actions/                Server actions (groups, expenses, settlements, notifications)
    cache/                  "use cache" data fetching functions
    offline/                IndexedDB queue, sync engine, utils
    ledger/                 Shared money parsing and deterministic split allocation
    server/                 Internal server-only helpers
    validation/             Request validation shared with ledger calculations
    constants.ts            Category icons, labels
```

## Planned native apps and authentication

The [native app proposal](docs/native-apps-plan.md) describes one repository containing
Next.js web, Swift/SwiftUI iOS, and Kotlin/Jetpack Compose Android clients with a shared
backend and API contracts. These native clients are planned; they are not implemented.

The [authentication proposal](docs/authentication-plan.md) covers Google, optional
password setup, and passkeys on the same existing account, including recovery and
native sign-in. Current production authentication remains Google-only. The first step
is an authority/domain/account-migration proof before adding or replacing login methods.

The first [service and command foundation](docs/api-foundation.md) is implemented:
web expense/payment actions call shared principal-based ledger services, and a draft
v1 command adapter has a generated JSON Schema (`bun run check:contracts`). The
[portable ledger specification](docs/ledger-spec.md) supplies 25 shared financial/date
fixtures consumed by TypeScript and the [native calculation libraries](packages/README.md).
Swift and Kotlin implement checked allocation and UTC/report dates with independent
builds and CI; native screens, authentication and device performance remain open.
Existing receipts and queued web formats
retain their original normalization. No public native HTTP/token endpoint is enabled.

[A0 authentication evidence](docs/authentication-spike.md) records the current
Auth.js constraints, candidate authority proof, migration preflight, and remaining
real-provider/domain/device checks. A0/N0 are still partially complete.

The separate [executable authority proof](experiments/auth-proof/README.md) now tests
passwords, recovery, virtual-browser passkeys and native OAuth protocol requirements
with pinned Better Auth packages and disposable Postgres. Its
[35-check results](docs/authentication-proof-results.md) keep staging/device gaps
explicit. It does not change the website's Google-only login or root dependencies.

Before rolling out identity changes, use the
[staging runbook](docs/auth-staging-runbook.md) and
[read-only identity audit](scripts/audit-identities.sql). The audit reports aggregate
binding/contact issues and actual constraint/index metadata without printing account
identifiers or credentials; a successful report is not an automatic migration approval.

[`0004_unique_provider_accounts.sql`](drizzle/0004_unique_provider_accounts.sql)
adds the intended `(provider, providerAccountId)` primary key. Review existing data
and live constraints first: duplicates/null keys or an already installed primary key
can stop the migration. It never selects a duplicate survivor or merges users. Schedule
its scan/write blocking through the reviewed migration process; builds do not apply it.
The change preserves user IDs, sessions, ledger rows and receipt formats. It does not
enable password or passkey login. Validation is recorded in the
[identity readiness audit](docs/audit/2026-12-01/identity-report.json).

## License

MIT
