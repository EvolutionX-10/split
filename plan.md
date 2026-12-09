# Split product delivery plan

Research and baseline: **23 November 2026 (Asia/Kolkata)**. Audited revision:
`8b5001db38a57301a3bc9ec8554e2d539e11b20a` (`origin/main`).

Planning PR #1 added the roadmap, contributor instructions, and baseline evidence.
The current execution roadmap below supersedes the original suggested sequence in section 7.
Dated progress and audit findings remain as evidence, not a list of work to repeat.
The product spans responsive Next.js web, native Swift/SwiftUI iOS, and native
Kotlin/Jetpack Compose Android, with one account and authoritative ledger.

## Current execution roadmap — 1 December 2026

Reconciled against `origin/main` at `1719b5b`, including PRs #5–#12. Implementation
in the repository does not establish deployment or production migration status.
The website is already responsive; further design work improves its character and
interaction quality. Native calculation libraries exist; native applications do not.

### Starting position

| Area                  | Verified repository progress                                                                        | Remaining boundary                                                                       |
| --------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Ledger integrity      | P0-A–F, P1-A and P1-C implemented; transactional receipts and owned queues                          | Production audit/migration rollout still needs environment-specific evidence             |
| Responsive web        | PR #5 implemented responsive public/workspace layouts, dialogs, zoom and accessibility improvements | Visual refinement, manual assistive-technology and physical-device checks                |
| Analytics and history | PR #6 implemented P1-B/D; PR #8 added paginated expense search/filter/sort                          | Cross-group search, drafts, editing/history, export and broader performance measurements |
| Backend foundation    | PR #9 extracted services, draft v1 commands, receipt compatibility and 25 portable vectors          | Authorized public HTTP/OpenAPI, native identity adapter and generated clients            |
| Authentication        | PR #10 recorded 35 isolated proof checks; PR #11 added identity readiness audit/constraint          | Real provider/mail/staging/native acceptance; passwords/passkeys are unshipped           |
| Native calculations   | PR #12 added Swift/Kotlin libraries and shared fixture consumers                                    | Xcode/iOS and Android application builds, UI, persistence, auth and device evidence      |

Latest recorded shipping suite: **257 tests**. Counts and earlier browser/native
results are historical evidence; each implementation PR records its own fresh checks.
Better Auth remains a candidate, not a selected production authority.

### Working rules and parallel work

- Choose one bounded unchecked task below per implementation PR. Start from a clean,
  current checkout; inspect remote progress before claiming something is missing.
- Use status **pending → active → implemented → validated**; record **blocked** with
  the exact missing input. Deployment is a separate recorded outcome. A phase closes
  only when its acceptance gate has evidence; scaffolded folders do not close it.
- Every handoff records task ID, revision/PR, dependencies, checks/results, limitations,
  and the next actionable task here. Preserve dated evidence and link detailed reports.
- Subagents are welcome for independent platform work, internet research, accessibility,
  performance measurement and review. Assign explicit ownership; avoid concurrent edits
  to shared contracts/schema/fixtures. Integrate and verify their work before completion.
- Parallel lanes: **1A design and 1B identity research/staging preparation**; later,
  **iOS and Android client work** after shared contracts stabilize. Web feature work
  can continue independently when it does not alter an unsettled auth/sync contract.
- Recheck primary platform/library documentation at implementation time, pin stable
  versions, and distinguish OS target, minimum supported OS, and experimental APIs.
  Skills guide choices; project requirements and measured results determine adoption.

### Phase 1 — Design direction, measurements and identity readiness

Status: **active**. The [design brief](docs/design/phase-one/README.md) records the first design review against `c4576a5`.

- [x] **1A.1:** Review the current landing, dashboard, group, expense and security flows.
      Explore two concrete visual directions using representative mobile/desktop screens,
      then record a chosen direction and rationale. A shared-expense notebook with
      receipt details is a candidate, not a predetermined redesign.
- [x] **1A.2:** Review [UI UX Pro Max](https://uupm.cc/) and its
      [skill source](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), alongside
      Apple HIG and Material guidance. Record the reviewed revision and useful rules;
      use relevant Next.js/SwiftUI/Compose guidance without copying a generic template.
- [x] **1A.3:** Specify typography, semantic color/amount tokens, iconography, group
      identity, density, motion and empty/error/pending states. Make amounts and actions
      easy to scan; use concise product copy. Share brand assets, preserve native controls.
- [x] **1A.4:** Capture current bundle/request sizes and repeatable route/input/scroll
      traces with fixtures and hardware/throttle settings. Set numeric regression budgets
      before redesign implementation; distinguish lab measurements from field data.
- [x] **1B.1:** Inventory staging configuration by names/readiness only using the
      [staging runbook](docs/auth-staging-runbook.md): dedicated database, stable HTTPS
      origin/RP, Google callbacks/test users, real sender, and future app identities.
      Available Google env variables establish presence only, not a successful login.
- [ ] **1B.2:** Run authorized read-only identity/ledger preflights on the intended
      staging dataset; record migration/backup/rollback requirements and unresolved
      identity collisions without automatic merges or production repairs.
- [ ] **1B.3:** Prepare macOS/Xcode and Android SDK/CI access, intended test devices,
      bundle/package identities and signing/domain association requirements. Minimal
      native auth harnesses are allowed before full app scaffolding to avoid an A0/N0
      dependency cycle. Record unavailable inputs; continue independent design work.

Gate: versioned design brief and baseline evidence, configuration readiness matrix,
and explicit authority/domain decisions still to prove. External setup gaps block only
the tasks that need them. Do not replace the current Google login in this phase.

### Phase 2 — Prove and integrate one account authority

Status: **pending**; continues A0, then A1–A3. Depends on lane 1B.

- [ ] **2.1:** Build a separate reviewed staging integration from maintained authority
      libraries. Keep disposable `experiments/auth-proof` isolated; do not deploy its
      fixture helpers or relax its database guards. Select the authority via an ADR
      after real Google, email, recovery, token/revocation and migration evidence.
- [ ] **2.2:** Prove Google → optional password → passkey on unchanged internal IDs,
      preserving actual old queued requests and receipt semantics through migration,
      failed cutover and rollback. Test collisions, expiry and concurrent linking.
- [ ] **2.3:** Prove native system-browser S256 PKCE, callbacks and app/domain associations
      with minimal signed harnesses. Separately prove direct AuthenticationServices and
      Credential Manager passkeys to API tokens, or explicitly record the temporary
      system-browser path and keep direct passkeys open for phase 5 acceptance.
- [ ] **2.4:** Deliver account/session adapters, optional password lifecycle, then web
      passkey lifecycle in separate PRs. Include recent reauthentication, named methods,
      recovery, last-method protection, session controls and durable abuse limits.
      Real mail failure/retry and cross-account outbox isolation must be exercised.

Gate: A0 decision and reviewed migration/rollback, then evidence per A1/A2/A3 increment.
Current Google access stays available until replacement paths pass. Desktop virtual
passkeys do not establish Safari, native, cross-device or lost-device recovery support.

### Phase 3 — Web design implementation and everyday features

Status: **pending**. Design tasks depend on 1A; ordinary web work need not wait for
phase 2. Security screens consume phase 2 interfaces when ready.

- [ ] **3.1:** Implement the chosen design in bounded PRs: tokens/components, public
      pages, then workspace/group/forms. Preserve the working responsive shell, keyboard
      focus, drafts, accessible tables, reduced motion and financial behavior.
- [ ] **3.2:** Add owned reload-restorable drafts, recent categories and duplicate-to-draft.
      A duplicate never writes a new expense without confirmation.
- [ ] **3.3:** Add period/group CSV export matching ledger totals, with membership checks
      and spreadsheet-formula protection. This can proceed independently of drafts.
- [ ] **3.4:** Specify revisions/conflicts and audit events before expense edit/delete/undo.
      Implement server rules and then UI; preserve history and explicitly resolve offline
      conflicts. Coordinate these contracts with phases 4 and 6 before adding native edits.
- [ ] **3.5:** Extend activity/cross-group search only after bounded authorized queries
      exist. Keep loaded-page-only offline search disclosed until scoped snapshots ship.

Gate per increment: targeted tests, typecheck/build, production browser and accessibility
checks at representative widths/zoom, plus before/after performance and screenshots.
Existing responsive, analytics and search work is regression coverage, not new scope.

### Phase 4 — Native API and repository boundaries

Status: **partial foundation** from PRs #9/#12; continues N0–N2. Contract design can
start now; authenticated API acceptance depends on phase 2 authority/token decisions.

- [ ] **4.1:** Publish authorized bounded group/history reads, financial commands and
      mutation status through HTTP/OpenAPI. Verify principals, membership, token kinds,
      conflicting credentials and errors; preserve old web receipts and payloads.
- [ ] **4.2:** Prove generated Swift/Kotlin clients against a real staging API, including
      invalid/expired credentials, Unicode/money/date cases and existing-user mapping.
- [ ] **4.3:** Move to the proposed monorepo layout as an isolated mechanical PR once
      identity integration and contracts are stable. Verify Vercel root, auth callbacks,
      service-worker scope, CI paths and existing queues. Coordinate before shared-path
      edits; the folder move is not a prerequisite for API research or auth harnesses.
- [ ] **4.4:** Pin mobile toolchains and record iOS/Android deployment/minimum versions,
      dependency policy, accessibility expectations and supported old-client cohort.

Gate: authorized API plus generated-client evidence, compatible old requests, and a
working web deployment configuration after the move. N0 is not complete just because
Swift/Linux and Kotlin/JVM calculations pass.

### Phase 5 — Native iOS and Android vertical slices

Status: **pending**, N3 and native A4 integration. iOS and Android can run in parallel
after phase 4 boundaries stabilize, using the phase 1 visual brief.

- [ ] **5.iOS:** Build a real Swift/SwiftUI app for the **iOS 27 design target**, using
      current stable Apple SDKs/libraries, native navigation, Dynamic Type, VoiceOver,
      AuthenticationServices and Keychain. Adopt system Liquid Glass controls and
      selective materials while preserving readable financial content and reduced
      transparency/motion behavior. Decide minimum OS separately with fallbacks.
- [ ] **5.Android:** Build a real Kotlin/Jetpack Compose app targeting **Android 17**,
      with Material 3 Expressive, adaptive layouts, edge-to-edge/insets, predictive Back,
      font scaling, TalkBack, Credential Manager and secure token storage. Recheck the
      current stable SDK/Compose APIs and keep experimental opt-ins explicit.
- [ ] **5.shared:** On each device: sign in → group/history → exact local split preview
      → expense/payment → server acknowledgement → matching web/native balances.
      Test refresh/revocation and account switches. Close direct native passkey lifecycle
      gaps from 2.3 with device evidence; do not treat a browser ceremony as native proof.

Gate: Xcode/iOS and Android SDK builds and real-device workflow evidence, plus measured
startup, input, scrolling, memory and network behavior. Shared fixtures pass in all three
languages. A native language or Liquid Glass appearance is not performance evidence.

### Phase 6 — Durable sync and complete offline data

Status: **pending**, N4. Protocol/schema work may start alongside phase 5 once phase 4
is stable; production client adoption follows the device slices.

- [ ] **6.1:** Specify revisions, authorized snapshots/change feeds, cursor reset,
      tombstones, membership removal and pending projections. Reconcile acknowledged
      writes exactly once; agree conflict semantics with 3.4 before implementing edits.
- [ ] **6.2:** Implement protected account-scoped snapshots and durable native outboxes
      (SwiftData/Core Data behind repositories; Room on Android). Persist intent before
      sending; keep owner/request IDs through crashes, retries and upgrades.
- [ ] **6.3:** Add scoped web offline snapshots and useful offline history on the same
      protocol. Retain public-only worker caching; never restore URL-keyed private pages.
- [ ] **6.4:** Exercise process death/reload during replay, lost responses, two devices,
      account changes, revoked membership, recovery, storage failure and app/SW upgrades.
      Display pending/confirmed state and last-sync time without inventing success.

Gate: full offline/account-switch acceptance matrix on web and physical phones;
no duplicate ledger writes, cross-account data or silently discarded pending changes.

### Phase 7 — Cross-platform beta and release readiness

Status: **pending**, N5–N6/A4. Depends on phases 2, 4–6 and the declared phase 3 MVP.

- [ ] **7.1:** Publish a feature-parity matrix: groups/invites/deep links, expense/payment,
      search, analytics, pending review and recovery; explicitly declare any deferred work.
- [ ] **7.2:** Complete account deletion/retention/tombstones, privacy/export, store-required
      login options (including Sign in with Apple assessment), reviewer access, support
      and current store-policy review. Preserve others' shared financial history.
- [ ] **7.3:** Verify migrations, backup/restore and rollback against old clients; measure
      API/SQL and client performance together. Record accessibility/manual screen-reader,
      real iOS/Android PWA, device keyboard, large-text, offline and network-loss outcomes.
- [ ] **7.4:** Produce signed TestFlight/Play test-track builds, collect beta results,
      resolve release blockers and prepare rollout/monitoring. Record production rollout
      separately; planning or PR approval alone does not deploy or publish stores.

Gate: documented beta acceptance, numeric performance-budget results, supported-client
compatibility, operational rollback and platform-specific signing/review evidence.

### Phase 8 — Expand from measured usage

Status: **deferred until core beta**. Reassess P2/P3 in section 6: group administration,
simpler settlements, recurring drafts, richer activity, themes/onboarding, multiple
payers/itemization, attachments/OCR and multi-currency. Prioritize concrete user needs;
ship each with its schema/auth/sync/performance dependencies instead of promising every
feature in the initial launch.

### Next work packet

Phase 1 design and inventory tasks were reviewed against `c4576a5` on 9 December.
See the [concept comparison and brief](docs/design/phase-one/README.md),
[performance baseline](docs/design/phase-one/performance.md) and
[staging inventory](docs/design/phase-one/staging.md).

After design review, begin **3.1** with the group header and ledger list. Compare the
implementation against the recorded performance budgets and accessibility checks.
Capture the group route with representative history before editing it; the current
baseline covers landing and expense entry.
**1B.2** needs a confirmed staging database, owner and scoped read-only connection;
**1B.3** can proceed independently once platform identities and tooling are available.

## Implementation progress

### Action authorization and validation — 23 November 2026

- [x] **P0-A:** Only a payment participant can record a settlement; the caller and both
      participants must belong to the group. Self-payments and invalid amounts are rejected;
      partial payments, overpayments, and recording money received remain supported.
- [x] **P0-B:** Expense actions validate payer/split memberships, participant uniqueness,
      positive bounded amounts, a maximum of 100 participants, and exact/percentage totals
      using integer hundredths. Recording another member's expense remains supported.
- [x] **P0-F:** Member-joined notifications use a server-only internal helper. Reminders
      require both memberships and a current positive bilateral debt. A transaction and
      group row lock enforce a 24-hour sender/recipient/group cooldown across concurrent requests.
      The drawer displays cooldown and already-paid feedback.
- [x] Add `test`/`typecheck` scripts, local database instructions, and CI using pinned
      Bun 1.3.14, a frozen lockfile, and disposable Postgres 17.

Validation: **63 integration tests passed** against real Postgres, including eight
simultaneous reminder requests producing one notification. Tests substitute session/cache
boundaries and isolate all database operations in a temporary schema; production auth is
unchanged. TypeScript, production build, and frozen-lockfile installation passed.
A production Chromium smoke test used a standard database session in a separate disposable
database: group access, reminder persistence, cooldown feedback, already-paid feedback
with a stale open drawer, and anonymous redirect all passed without uncaught page errors.
Google OAuth itself was not exercised.

Remaining after this step: shared allocation/rounding, atomic writes, queue safety, and responsive work.

### Shared allocation and atomic writes — 23 November 2026

- [x] **P0-C:** Shared decimal parsing and integer-paise allocation now drive both the
      form and server. Equal/percentage splits conserve the bill, allocate remainders by
      fractional share then stable participant ID, and allow zero shares without negatives.
      Exact inputs require exact totals; the form displays under/over allocation immediately.
- [x] **P1-A implementation:** Expense/split, group/owner, and invite/notification writes
      now run in transactions; caches invalidate after commit. Concurrent joins lock the
      group row. Add a generated migration for unique `(groupId, userId)` memberships.
- [x] Add a [read-only historical audit](scripts/audit-ledger.sql). It reports duplicate
      memberships, reconciliation errors, negative/duplicate/missing shares, and participants
      outside the recorded group. No historical allocations or roles are automatically repaired.

Validation: **100 tests passed** across calculation and real-Postgres suites, including
1,000 seeded fixtures for each of equal/percentage allocation, order independence,
maximum amounts, preview/persistence agreement, injected rollback failures, eight-way
concurrent joins, and safe migration refusal on historical duplicates. Generated metadata
changes only the membership unique constraint. TypeScript and the production build passed.

Production Chromium checks covered equal/percentage/exact previews and saved rows,
one-paise validation, keyboard field navigation, and local previews while offline. The
form fit 320/390/767px widths with a long member name; the existing desktop gate remains
at 768px and above. No uncaught page errors occurred. Tests used a standard database
session in a disposable database; Google OAuth was not exercised.

Calculation-only Chromium microbenchmarks on an Intel Xeon Platinum 8573C with 4× CPU
throttling measured p95 around **0.16ms for 50 members** and **0.24ms for 100 members**.
These are batched synthetic samples, excluding render/network costs, not mobile-device
or Core Web Vitals measurements. The [validation report](docs/audit/2026-11-23/allocation-report.json)
records the browser, fixture sizes, warmup, batches, and checksum; `bun run benchmark:splits`
provides a repeatable local Bun benchmark. Ordinary form splitting does not currently
justify a worker based on these results.

Rollout: run the audit and review duplicate memberships before applying
`drizzle/0001_unique_group_members.sql`. The migration refuses duplicates without
removing them; production data has not been inspected or modified. README documents
incremental rollout for existing databases created with `db:push`.

Remaining after this step: queue ownership/idempotency, analytics/timezone improvements,
responsive layouts, and the feature backlog.

### Account-isolated queue and duplicate-safe replay — 23 November 2026

- [x] **P0-D:** Version-2 IndexedDB rows have an immutable account/request identity.
      Every query, retry, and discard is scoped to that account. Sign-out preserves
      queued changes, locks stale tabs, and uses a full navigation; session verification
      and page-hide gating protect returning account views. Older unowned rows remain
      untouched for manual recovery and are never assigned to a new login.
- [x] **P0-E:** A write-ahead client queue persists the request ID before online or
      offline submissions. PostgreSQL advisory transaction locks and a composite receipt
      primary key serialize replays. Ledger writes and receipts commit together; identical
      retries return the original record and changed payloads conflict. Every replay
      rechecks account, session, and group authorization.
- [x] **P1-C:** Saved-changes screens and banners distinguish waiting/syncing/paused/failed
      work, update immediately, refresh after acknowledgement, and offer explicit retry
      or confirmed local discard. A failed observer cannot turn a durable save into a
      false failure and cause a second request ID.
- [x] Remove private URL-keyed HTML/RSC/API caching and the navigation cache warmer.
      The new worker clears known legacy runtime caches and caches public assets only.
      This deliberately changes offline reloads to a generic fallback; loaded forms
      still save offline, and pending changes stay on the device. Complete account-scoped
      offline snapshots are not implemented by this step.

Validation: **121 tests passed** across real Postgres, IndexedDB, and calculation suites.
Cases include expense/payment replay after lost responses, concurrent requests, changed
payload races, independent owners, explicit receipt uniqueness, ledger/receipt rollback,
account switching, expired sessions, legacy quarantine, immediate notifications, and
explicit retry after rejection. Type checking and the production build passed.

Production Chromium checked a real database session with two accounts and a service
worker: old-cache removal, lost-response recovery without duplicate writes, offline
saves, A/B queue isolation, membership rejection/retry, actual sign-out preservation,
returning-account replay, storage failure without a write, and a public offline reload
without private content. No uncaught page errors occurred. See the
[browser report](docs/audit/2026-11-23/offline-report.json). Google OAuth was not exercised.

Rollout: apply `drizzle/0002_mutation_receipts.sql` before deploying. The new table is
empty initially and does not alter historical ledger rows. Old clients without ownership
and request IDs cannot write; reload old tabs. Retain receipts to protect delayed retries.
Production data has not been inspected or modified. README documents legacy recovery
and the reduced offline page-caching behavior explicitly.

### Responsive workspace and accessibility — 30 November 2026

- [x] Remove the root desktop gate and phone-width shell. Keep bottom navigation below
      640px, introduce a tablet rail from 640px and a 240px sidebar from 1024px, and let
      document scrolling accommodate zoom and changing viewport heights.
- [x] Add dashboard/member grids, a wide-screen expense/balance layout, bounded expense
      forms, analytics grids, and matching loading/error states. Group actions remain
      in normal flow; expense submission uses document flow and navigation/safe-area spacing.
- [x] Recompose the landing page into text beside a legible example with no overlapping
      amounts. Login, invitations, account verification, and the offline fallback all
      work without a desktop blocker. Remove the PWA portrait orientation restriction.
- [x] Share a single Radix dialog tree across group creation, invitations, and payments.
      CSS changes a bottom sheet to a centered dialog at 640px without remounting fields.
      Add explicit close/copy/back names, payment/date labels, pressed/current states,
      visible focus, a skip link, larger controls, and recoverable clipboard errors.
- [x] Enable browser zoom, add chart data tables, remove the looping full-screen loader,
      disable chart entrance animations, and respect reduced motion globally.

Validation: **121 existing regression tests passed**, plus TypeScript, a production
build, and frozen-lockfile installation. Chromium layout, interaction, zoom, and
accessibility results and screenshots are recorded in the
[responsive report](docs/audit/2026-11-30/responsive-report.json). Fixtures use standard
database sessions in disposable local Postgres; production authentication is unchanged.
Long unbroken names, maximum individual amounts, 0/1/50 groups, and 51 group members
were exercised. Browser checks exposed and fixed invitation/member/notification reflow
and debt-label contrast issues. Actual browser zoom was checked at 200% and 400%, not
only simulated with device scale. No production data or schema changed in this step.

Limits: Chromium automation does not establish iOS/Android PWA or virtual-keyboard
behavior. Real-device and manual screen-reader checks, field performance measurements,
and analytics/timezone correctness remain open. Offline reloads still show a public
fallback; this PR does not add account snapshots.

### Outstanding analytics and explicit date semantics — 30 November 2026

- [x] **P1-B:** An indexed pure reducer computes outstanding debt from authoritative
      active shares and payments, carrying the opening balance into every reporting
      period. Payment-only and empty periods retain a chart; partial/excess payments
      preserve signed balances. Spending and payments have separate meanings.
- [x] Use integer paise for summaries, chart/table values, and card balance arithmetic.
      This also removes phantom ₹0.00 cards after crossed expenses and a payment.
      Read expenses/shares/payments in one read-only repeatable-read snapshot, recheck
      live membership before cached reads, and include the reporting day in cache keys.
- [x] **P1-D:** Device-local expense input preserves the untouched current instant,
      including milliseconds and the later occurrence of a repeated DST hour. Edited
      skipped clock times are rejected; edited repeated times choose the earlier one.
      The server accepts Date/offset-bearing ISO instants and rejects ambiguous strings.
- [x] Use Asia/Kolkata for ledger display, notifications, report days, and calendar-period
      boundaries. Show the zone, opening/latest balances, exact paise, and accessible
      tables. Retain future-dated expenses with a notice; label the legacy settled-share
      limitation and retain former payers in spending totals.

Validation: **153 tests passed**, including 100 seeded multi-member ledger fixtures,
conservation, maximum amounts, concurrent writes/consistent snapshots, authorization,
SQL totals above individual-expense bounds, and Kolkata/New York DST cases. Type checking,
frozen-lockfile install, and the production build passed. Production Chromium checks,
source research, screenshots, and calculation benchmarks are recorded in the
[analytics report](docs/audit/2026-11-30/analytics-report.json).

The calculation benchmark compares the old nested lookup with the new reducer at
100/1,000/10,000 expenses and 2/10/50-member fixtures. The old calculation omits payments
and opening balances; the new reducer also computes summaries. Timings exclude database,
transport, and rendering, and host load is not controlled. The reducer runs on the server;
no client worker is added. Query pagination/SQL aggregation, route bundle/performance
traces, field metrics, and real-device checks remain separate work.

No database migration, dependency, historical timestamp correction, or ledger rewrite
is included. Existing legacy settled flags retain their current effect, with an explicit
notice that earlier flag-change timing is not reconstructed.

### Expense search and paginated history — 30 November 2026

- [x] Add description, category, payer, Kolkata date, amount and date/amount sort filters
      with shareable URL state, browser Back, reset, empty/error recovery and page links.
- [x] Replace the unbounded group-home expense payload with 50-row history reads.
      Tuple cursors preserve timestamp microseconds and deterministic ID ties, are
      bound to account/group/filter state, and never substitute for fresh authorization.
      Count, rows and payer metadata use one read-only repeatable-read snapshot.
- [x] Add generated group/date/id and group/amount/id indexes; decorate the bounded
      page with payer data after selecting it. Financial balances and pending items
      remain unfiltered. No financial writes or authorization policy change is added.
- [x] Filter only the current loaded page while offline, showing its explicit limit.
      Reconnect and reapply for complete server results. No private page cache/search
      snapshot is added; cross-group/activity and complete offline search remain open.

Validation: **179 tests passed**, including all four cursor orders, ties, next/previous,
concurrent insertions, PostgreSQL microseconds, membership/account boundaries, literal
wildcards, exact ranges, invalid direct requests and date boundaries. TypeScript,
frozen-lockfile installation and the production build passed. The
[search audit](docs/audit/2026-11-30/search-report.json) records browser workflows,
responsive/accessibility checks, screenshots and 10,000-row representative query plans.
The generated migration changes only two indexes and no financial rows. Its build can
block concurrent writes on a populated deployment; queries remain correct before it.

The [separate native/authentication planning PR](https://github.com/EvolutionX-10/split/pull/7)
can be reviewed independently. It proposes SwiftUI/Compose and optional passwords/passkeys,
with API/identity proof gates before native scaffolding or authentication replacement.

**Still open:** cross-group/activity search, drafts/editing/export, broader performance measurement, complete scoped
offline snapshots, and the feature backlog. The audit below describes the original
revision; the progress sections above record subsequent fixes.

## 1. What exists and how it feels

The app already has Google sign-in, groups, invitations/QR codes, equal/percentage/exact
splits, partial/overpayments, notifications, charts, and an IndexedDB mutation queue.
These are existing features to improve, not new features to build again.

The mobile landing page has a coherent dark palette, indigo accent, and a clear primary
action. Its floating sample cards overlap enough to obscure a balance in the captured
390px view. Muted small text, a large decorative area, and repeated full-screen loaders
deserve review. Authenticated screens use compact cards, bottom navigation, drawers,
and a narrow shell, based on source inspection; their usability was not tested signed in.

Desktop is currently unavailable by design: `src/components/providers/mobile-only.tsx`
replaces all content with an overlay at `md` (768px), including the landing page,
login, and offline fallback. The app shell and bottom navigation also use `max-w-md`.
Removing the overlay alone would leave the rest of the desktop experience unfinished.

Baseline captures: [mobile landing](docs/audit/2026-11-23/mobile-home.png),
[desktop blocker](docs/audit/2026-11-23/desktop-home.png).
Raw browser observations: [report.json](docs/audit/2026-11-23/report.json).

### Verification performed

Installed dependencies were already available. Bun was absent, so checks used Node
24.22.3 with the repository's installed Next.js 16.2.9 and TypeScript binaries.

| Check                                                                       | Result and limits                                                                                                                                                                               |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `node node_modules/typescript/bin/tsc --noEmit`                             | Passed.                                                                                                                                                                                         |
| `node node_modules/next/dist/bin/next build`                                | Passed; all 18 static-generation entries completed.                                                                                                                                             |
| `node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port 3000` | Production server started and served the tested pages.                                                                                                                                          |
| Headless Chromium via Playwright, 900px viewport height                     | `/`, `/login`, `/~offline` returned HTTP 200 at widths 320, 390, 767, 768, 1024, 1440; no uncaught page exceptions or document horizontal overflow observed.                                    |
| Actual visible content                                                      | Mobile content visible below 768px; every tested page showed only “Mobile Only Experience” at 768px and above. HTTP 200 therefore does not establish a usable desktop page.                     |
| Landing primary action                                                      | “Get started free” navigated to `/login`, where the Google button was visible at 390px.                                                                                                         |
| Anonymous route protection                                                  | `/dashboard`, `/groups/test`, `/expenses/new`, `/notifications`, `/profile` redirected to `/login`. This does not verify action authorization.                                                  |
| Reduced-motion emulation                                                    | Three `float` animations continued running on the mobile landing page.                                                                                                                          |
| Viewport / landmarks                                                        | Zoom restrictions present: `maximum-scale=1, user-scalable=no`; two nested visible `main` elements on mobile public pages.                                                                      |
| PWA manifest/icons                                                          | Manifest and each referenced icon returned HTTP 200. This does not establish offline replay or installation quality.                                                                            |
| Calculation reproduction                                                    | Executed the calculation block extracted from `expenses.ts`: ₹0.03 equally split five ways produced `[-0.01, 0.01, 0.01, 0.01, 0.01]`; ₹0.05 split 50/50 produced `[0.03, 0.03]`. No DB writes. |

The shared desktop control tool was unavailable, so repeatable browser checks used the
installed headless runner. Google OAuth client ID/secret were absent. No real sign-in,
group creation, financial write, private-screen interaction, or multi-account/offline
replay was exercised. No Lighthouse/Core Web Vitals score or local-calculation timing
was measured. Findings below distinguish source evidence from browser reproductions.

## 2. Priority fixes before expanding the ledger

P0 means protect ledger integrity and account isolation before broader feature rollout.
These are source-audit findings except the two reproduced rounding examples.

| ID   | Finding and source                                                                                                                                                     | Planned change and acceptance criteria                                                                                                                                                                                                                                                           |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P0-A | `src/lib/actions/settlements.ts` checks membership of supplied `fromUserId`, not the authenticated caller or recipient.                                                | Define recording rights: a group member may record a payment involving themselves; any broader owner capability must be explicit. Validate caller and both participants, reject self-payments/nonpositive amounts, and cover outsider/member/participant requests directly in integration tests. |
| P0-B | `src/lib/actions/expenses.ts` does not validate payer/split membership, duplicate participants, exact totals, or percentage totals on the server.                      | Enforce all invariants at the action boundary, with bounded money/participant inputs. Direct calls must reject invalid data even when bypassing the form.                                                                                                                                        |
| P0-C | Equal rounding adjusts only the first row; percentage shares round independently (`expenses.ts`).                                                                      | Introduce shared integer-paise allocation. Sum of shares equals the expense; all shares are nonnegative; preview and persisted rows agree. Cover tiny amounts, uneven groups, percentage ties, and maximum supported values.                                                                     |
| P0-D | `src/lib/offline/db.ts` has no queue owner; `sync.ts` replays all rows with the current session; profile logout does not isolate pending data.                         | Scope queue, snapshots, and private caches to user ID. Pause replay on expired/mismatched sessions. Test A → logout → B, including reload/offline mode; B must never see or submit A's work. Offer a clear policy for preserving pending work without silently deleting it.                      |
| P0-E | Offline mutation IDs never reach actions; the flush lock is tab-local (`src/lib/offline/sync.ts`).                                                                     | Persist an owner-scoped client mutation ID with a unique DB constraint in the same transaction as the ledger write. Identical replay returns the original result; reuse with a different payload is rejected. Lost responses and concurrent tab flushes create one financial record.             |
| P0-F | `src/lib/actions/notifications.ts` exports an unauthenticated internal mutation helper from a `"use server"` module; reminders check login only.                       | Move internal notification creation into a server-only helper. Authorize reminder sender/recipient membership, verify an eligible debt, and enforce a cooldown. Test callable action boundaries; do not rely on UI visibility.                                                                   |
| P1-A | Expense/split and group/owner inserts are separate; member uniqueness is absent (`actions/expenses.ts`, `actions/groups.ts`, `actions/invite.ts`, `db/schema/app.ts`). | Use transactions and a unique `(groupId, userId)` constraint. Audit existing duplicates before migration; fault injection leaves no partial ledger/group, and concurrent invite acceptance yields one membership.                                                                                |
| P1-B | “Balance over time” ignores settlements and calls `allSplits.find` per expense (`src/lib/cache/groups.ts`).                                                            | Define it as outstanding balance, include settlement events and opening balance before the selected range, and index splits once. A fully settled debt reaches zero and chart totals agree with cards.                                                                                           |
| P1-C | Queue insertions do not notify subscribers; online failed rows still show “Syncing” (`offline/queue.ts`, `offline-provider.tsx`).                                      | Show separate waiting/syncing/failed/conflict states, per-item retry and deliberate discard, immediate counts, and refreshed server balances after acknowledgement.                                                                                                                              |
| P1-D | UTC text initializes a `datetime-local` input (`src/components/add-expense-form.tsx`).                                                                                 | Format local input time correctly, serialize instants explicitly, and define display/day-bucketing timezone. Test Asia/Kolkata and a DST-observing zone; an untouched default records the actual current time.                                                                                   |

## 3. Responsive product and visual design

Preserve the existing dark/indigo identity. Make amounts and the next useful action
more prominent than decoration; use consistent tokens for surfaces, borders, spacing,
typography, semantic debt/credit colors, and focus. Labels and signs must convey balance
direction without relying on red/green. Use tabular numerals and consistent `Intl.NumberFormat`.
Keep INR as the first supported currency while introducing a central formatter.

Proposed layout ranges are starting points, to adjust when real content stops fitting,
following [responsive design guidance][responsive]. Use CSS for layout rather than
branching initial markup on `window.innerWidth`.

| Viewport   | Proposed experience                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 320–639px  | Single column, safe-area-aware bottom navigation, full-width cards, bottom sheets with scrollable form content. Primary actions remain visible above the keyboard.                         |
| 640–1023px | Compact navigation rail where space permits; two-column group cards; readable, bounded form width. Sheets may become centered dialogs without resetting drafts.                            |
| 1024px+    | Approximately 240px sidebar plus fluid workspace capped around 1440px. Dashboard summary row and group grid; group page has activity and a balance panel; analytics uses a grid of charts. |

Desktop group-page sketch:

```text
┌─────────────┬─────────────────────────────────────────────┐
│ Split       │ Group title / tabs            Add expense   │
│ Groups      ├───────────────────────────────┬─────────────┤
│ Activity*   │ Search / filters              │ Balances    │
│ Alerts      │ Expense / settlement history  │ Settle up   │
│ Profile     │ Load more                     │ Members     │
└─────────────┴───────────────────────────────┴─────────────┘
*Cross-group activity is a later feature, not an existing route.
```

- [x] Replace `MobileOnly`; rebuild `(app)/layout.tsx`, `bottom-nav.tsx`, public pages,
      group tabs, fixed action positions, offline banners, and loading/error states together.
- [x] Use one primary `main`, a skip link, labeled navigation, and `aria-current`.
      Give add/copy icon buttons accessible names; associate form labels with inputs.
- [x] Use the existing Dialog/Drawer primitives for a shared responsive form container;
      preserve focus, draft values, Escape/Back behavior, and return focus to the trigger.
- [x] Add a desktop landing composition with text beside a legible app preview and a
      feature grid. Avoid overlapping monetary values in the phone preview.
- [x] Enable zoom; verify 320 CSS-pixel reflow and 200%/400% zoom. Use 44px touch targets
      as the project goal, and meet WCAG's 24px minimum/spacing rules where applicable.
      See [reflow][reflow] and [target size][targets].
- [ ] Validate long names, large amounts, 0/1/50 groups, empty charts, offline banners,
      virtual keyboard, keyboard-only forms, and focused controls near sticky navigation.
- [ ] Check contrast, non-color chart labels, and a data-table alternative for charts.
      Automated accessibility checks supplement manual keyboard/screen-reader checks.

## 4. Animation that supports speed

Use existing CSS/Tailwind animation support first. Start with 120–180ms button/status
feedback and 180–240ms dialog/panel transitions; these are proposed design tokens to
validate on devices. Prefer `transform` and `opacity` over animated `width`/`left`
(the current `slide-bar` loader animates layout properties). Follow [animation guidance][animation].

- [ ] Add an explicit reduced-motion path for hero cards, loaders, drawers, and Recharts;
      use static feedback without changing the meaning of loading/success/error states.
      Stop decorative autoplay after a brief introduction or provide a pause control.
- [ ] Replace repeated full-screen loaders with stable route skeletons and local pending
      buttons. Keep labels readable and announce save/sync/error status politely.
- [ ] Keep totals legible during updates; never delay expense input or server submission
      to finish an animation. Avoid progress meters that imply measured progress without data.
- [ ] Record performance traces under CPU throttling and inspect layout/paint work and
      dropped frames. Emulate reduced motion in browser regressions ([reference][motion]).
- [ ] Consider Motion only if a later interaction needs interruptible orchestration that
      CSS and existing primitives cannot provide; require a measured bundle/UX justification.

### Design skills and references researched

[Vercel's Web Interface Guidelines][guidelines] and the official
[web-design-guidelines agent skill][design-skill] provide a practical review checklist
for focus, forms, motion, semantics, and responsive layouts. Its skill metadata and
bundled reference were inspected as research; no third-party skill was installed.
[React Best Practices][react-practices] is useful for reviewing waterfalls, bundle size,
and unnecessary client work in this Next.js stack. Adopt relevant rules selectively
and pin/review any future imported skill; the local `AGENTS.md` remains the project guide.

## 5. Fast local calculations and reliable offline work

Local previews should respond immediately while server authorization and durable writes
remain authoritative. The existing queue is a starting point; it is not yet a complete
local data model.

1. **Shared math first.** Add pure `parseMoney`, `allocateEqual`, `allocatePercentage`,
   `validateExact`, and `reduceLedger` functions in a client-safe module. Parse decimal
   strings directly into paise, not through binary floats. Use quotient/remainder or
   largest-remainder allocation with a stable participant-ID tie-break. Percentage
   weights use integer basis points totaling 10,000. Bound intermediate multiplication
   and aggregate totals to safe integers ([numeric limits][integers]); use BigInt internally
   if the supported bounds require it. Keep Postgres numeric serialization explicit.
2. **Match the form to stored results.** Show each person's actual allocated share,
   including remainder differences. Exact inputs show the unallocated amount immediately.
   Cache a draft locally per user/group and restore it after navigation/reload.
3. **Make the ledger atomic and replayable.** Implement P0-A–F and P1-A before optimistic
   writes. Add backwards-compatible queue-version handling and an upgrade path for old
   unowned entries that never attributes them automatically to the next signed-in user.
4. **Add scoped snapshots.** Store only authorized group/member/ledger data in IndexedDB;
   reconcile server revisions and pending mutations without applying either twice. Mark
   projected balances as pending, distinguish offline from server rejection, and show
   last-sync time. Membership removal must block replay and clear inaccessible snapshots.
5. **Remove avoidable work.** Replace nested split searches with maps; paginate database
   history queries with stable `(date, id)` cursors. Revisit prefetch only with account-safe
   storage; the old cache warmer was removed. Narrow broad `"groups"` invalidation to affected users/groups. Load charts only
   where needed. Profile before adding manual memoization to React Compiler output.
6. **Benchmark, then choose workers.** Fixtures: 2/10/50 members and 100/1,000/10,000 ledger
   events. Record cold/warm p50/p95, hardware, browser, CPU throttle, payload size, and
   calculation/render timing separately. Proposed budget: p95 preview math under 10ms
   for 50 members and no calculation-induced task above 50ms. If large ledger reductions
   exceed budget, move those to a Web Worker with request IDs/cancellation; keep ordinary
   form splitting simple. Workers have messaging costs and cannot update the DOM
   ([worker guidance][workers]). These budgets are goals, not baseline measurements.

For page performance, target field p75 LCP ≤2.5s, INP ≤200ms, and CLS ≤0.1; report lab
results separately from real-user results ([Core Web Vitals][vitals]). Establish bundle
and request-count baselines before setting regression budgets.

## 6. Feature backlog

Effort is relative: S = one focused change, M = several connected changes,
L = schema/sync/UI work across multiple PRs. Sequence features after the integrity work;
the first responsive shell can proceed alongside isolated correctness fixes.

| Priority | Feature / user value                                                       | Dependencies                                                           | Effort | Done when                                                                                                                                                |
| -------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1       | Search/filter/sort expenses and activity by person, category, date, amount | Paginated history API                                                  | M      | URL preserves filters; reset, Back, empty results, and scoped offline search work.                                                                       |
| P1       | Editable/deletable expenses with audit history and undo                    | Shared math, authorization, transactions, revision/conflict handling   | L      | Permission checks and revisions preserve an inspectable history; conflicting offline edits require resolution.                                           |
| P1       | Drafts, recent categories, duplicate expense                               | Scoped local storage and correct allocation                            | M      | Reload restores drafts; duplicate creates an editable new draft, never a financial write by itself.                                                      |
| P1       | Sync center and clear recoverable errors                                   | Owned/idempotent queue                                                 | M      | Waiting/failed/conflict records have useful actions; successful replay updates balances once.                                                            |
| P1       | CSV export for a group and selected period                                 | Stable ledger/currency/date semantics                                  | M      | Export matches visible totals, respects membership, and neutralizes spreadsheet formula injection.                                                       |
| P2       | Group settings, archive, invite rotation, member roles                     | Authorization policy and membership constraints                        | M      | Old invites stop working; archived data stays readable; leaving cannot silently erase outstanding balances.                                              |
| P2       | Suggested simpler settlements                                              | Shared ledger reducer                                                  | M      | Suggested transfers preserve each member's net balance; no payment is written without explicit confirmation. Do not promise a globally minimal solution. |
| P2       | Recurring expense templates and reminders                                  | Idempotency, revisions, timezones, abuse limits                        | L      | Start with “due” drafts users confirm; recurrence does not duplicate around reconnect/DST.                                                               |
| P2       | Cross-group activity and richer analytics                                  | Paginated ledger queries and P1-B                                      | M      | Group totals reconcile; paid/owed/settled are clearly distinguished; charts have readable alternatives.                                                  |
| P2       | Theme preference and onboarding/demo                                       | Accessible tokens and responsive shell                                 | M      | System/light/dark persist without flashing; an isolated sample dataset works without production-auth bypasses.                                           |
| P3       | Multiple payers, weighted/itemized splits                                  | Math policy and new schemas/tests                                      | L      | Payer totals and allocated shares both equal the bill; local/server results match.                                                                       |
| P3       | Receipts and optional OCR                                                  | Authorized object storage, limits, privacy/deletion policy             | L      | Attachments are access-controlled; OCR is an editable suggestion and never silently changes an amount.                                                   |
| P3       | Multi-currency groups                                                      | Currency schema, exponents, rate provenance, rounding/migration policy | L      | No mixed-currency sum without explicit conversion; historical rates and originals remain inspectable.                                                    |

## 7. Original PR sequence and continuing validation gates

The sequence below is retained as historical context. Use the current execution
roadmap above to choose new work; the validation gates still apply.

1. **Planning PR — plan and contributor guide.** Preserve the baseline screenshots/report,
   research links, test limitations, and Git identity requirements. No runtime changes.
2. **Action authorization and validation.** P0-A/B/F; add a test runner and isolated
   integration fixtures with outsider, participant, and invalid-request cases.
3. **Shared allocation and atomic writes.** P0-C/P1-A; add property tests for conservation,
   nonnegative shares, deterministic allocation, and safe bounds. Audit existing financial
   inconsistencies and propose a repair report before changing historical records.
4. **Queue ownership and idempotency.** P0-D/E and P1-C; versioned migrations, account-switch
   tests, duplicate/lost-response/concurrent-tab replay, partial failure, and expired auth.
5. **Responsive shell and accessibility.** Implement section 3, including public pages;
   browser checks at 320/390/640/767/768/1024/1440px and immediately around chosen breakpoints.
6. **Performance, analytics, and motion.** P1-B/D and sections 4–5; attach before/after traces,
   fixture sizes, and bundle results. Confirm settlement/chart reconciliation.
7. **Daily-use features.** Ship search, drafts, editing/history, and export as separate
   reviewable increments; then reassess the P2/P3 backlog with actual usage feedback.

For runtime PRs, require type check, production build, relevant unit/integration checks,
and a production browser smoke test. Add CI with a pinned Bun version and frozen lockfile;
keep test credentials out of logs and use a disposable database. Add Playwright regression
coverage once fixtures can sign in safely in tests, and automated accessibility scans
alongside manual keyboard, zoom, and screen-reader checks.

Offline acceptance matrix must include initial online visit → offline reload, cached versus
unvisited routes, create while offline → reconnect, refresh during replay, commit succeeded
but response lost, two tabs, expired session, logout/account switch, removed group membership,
storage failure, and service-worker upgrade with pending mutations. Include real iOS Safari
and Android Chrome PWA checks; a desktop Chromium emulation alone cannot establish those.

No item is complete until its evidence and limitations are recorded. Signed-in end-to-end
validation requires a dedicated database and Google OAuth test configuration; use isolated
fixtures and test-only session setup where appropriate, never a production auth bypass.

## Sources

Primary documentation and official design/skill resources accessed 23 November 2026.
Recommendations and budgets above are project proposals, not claims that these sources
have measured this app.

[responsive]: https://web.dev/articles/responsive-web-design-basics
[reflow]: https://www.w3.org/WAI/WCAG22/Understanding/reflow.html
[targets]: https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
[animation]: https://web.dev/articles/animations-guide
[motion]: https://web.dev/articles/prefers-reduced-motion
[guidelines]: https://vercel.com/design/guidelines
[design-skill]: https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines
[react-practices]: https://vercel.com/blog/introducing-react-best-practices
[integers]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER
[workers]: https://web.dev/articles/off-main-thread
[vitals]: https://web.dev/articles/vitals

## 8. Native clients and expanded authentication proposal

Research added **30 November 2026** in response to the request for native iOS/Android
alongside Next.js, plus optional passwords and passkeys for existing Google users.
This is a planning decision point; the website has not been moved and native/auth
implementation is not claimed complete.

- [Native apps and monorepo plan](docs/native-apps-plan.md): Swift/SwiftUI on iOS,
  Kotlin/Jetpack Compose on Android, and Next.js on web in one repository. Share API
  contracts, backend services, brand tokens and financial fixtures; maintain platform
  UIs and storage. Ship one real cross-platform vertical slice before promising parity.
- [Authentication plan](docs/authentication-plan.md): keep Google, let an existing user
  add a password and multiple passkeys to the same account, and preserve ledger/outbox
  ownership. Compare a maintained self-hosted authority with managed OIDC through a
  concrete proof phase; current Auth.js database sessions and experimental passkeys
  make this more than a provider toggle.

Start with A0/N0: verify the authority, stable login/RP domains, account migration,
Google/password/passkey recovery, native PKCE and direct-passkey capability, API principal,
and golden money/date fixtures. Next extract the backend service/API boundary, perform
an isolated monorepo move, and build Swift/Kotlin vertical slices. Native outboxes,
authorized snapshots/change feeds, release signing and store/account lifecycle work
follow their explicit gates. Web feature delivery can continue alongside the proof.

The proposals include primary sources, constraints, relative effort and acceptance tests.
No identity provider, email sender, native project, secret, signing account, migration or
store release has been provisioned. Native performance must be measured on devices.

### A0/N0 foundation progress — 30 November 2026

- [x] Extract expense/payment application services with an explicit internal principal
      and database dependency. Existing web actions keep session verification and cache
      invalidation; financial policy, transactions and receipt normalization are preserved.
- [x] Add a strict draft v1 command adapter with minor-unit strings, integer basis points,
      UTC millisecond instants and a generated JSON Schema checked in CI. Its internal
      executor calls the same services; it is not a public API or native token verifier.
- [x] Publish 25 portable split/date vectors and a TypeScript consumer for future
      Swift/Kotlin ports, including UTF-16 remainder ties and distinct Unicode IDs.
- [x] Freeze pre-extraction expense/payment receipt hashes, verify both against original
      actions at `ff5ec12`, and test current replay against independently seeded receipts.
- [x] Record [A0 source evidence and proof requirements](docs/authentication-spike.md),
      including deployed identity-binding preflight and direct native passkey/token gaps.
- [ ] Complete the isolated authority proof, select domains/authority, and demonstrate
      real-provider recovery, migration/rollback, native PKCE and passkey/token behavior.
- [ ] Publish an authorized HTTP/OpenAPI boundary and prove generated native clients.

Validation: **245 tests passed**, plus two separate checks of frozen hashes using the
original actions. Frozen dependency install, contract drift check, TypeScript and the
production build passed. A production-browser smoke test exercised desktop expense
and payment writes, then mobile offline save/reconnect/reload: two expenses, one payment,
three receipts, no pending commands and no page errors. See the
[service boundary documentation](docs/api-foundation.md) and
[audit report](docs/audit/2026-11-30/native-foundation-report.json).

These are partial N0 and A0 preparation results. The authority acceptance gate, native
builds, monorepo move, complete read API, snapshots and distribution remain open. No
provider configuration, database migration or production financial repair was performed.

### Isolated authority proof — 30 November 2026

- [x] Add an unshipped Better Auth/OAuth Provider/Passkey 1.7.29 package with an
      independent frozen lockfile, disposable Postgres schema and separate CI job.
- [x] Exercise optional password setup on imported synthetic Google identities,
      email verification, reset expiry/reuse, browser-session revocation and reset limits.
- [x] Exercise public-client S256, exact redirects/resources, strict API token checks,
      credential confusion, refresh rotation/replay and actual JWT expiry after revocation.
- [x] Exercise browser passkey registration/login with a virtual resident authenticator,
      stale enrollment, replay and signed challenge/origin/RP/user-verification negatives.
- [x] Check preserved ledger IDs/receipt hashes, ambiguous identity rejection, partial
      import rollback, forced reauthentication policy and connection/schema isolation.

Validation: **35 proof checks and 245 shipping tests passed**. Both package type
checks/frozen installs, contract drift check, production build and public browser smoke
passed. See the [results and remaining gates](docs/authentication-proof-results.md)
and [sanitized audit](docs/audit/2026-11-30/auth-proof-report.json). Local browser
downloads were blocked; checks select an available Chromium or download Playwright's
browser when absent, recording the actual version without privileged package installation.

Better Auth remains a staging candidate. A0 is open for real Google/mail/domain/native
flows, operational migration/rollback, recovery and grant-revocation acceptance. No
shipping auth/provider/schema/root-dependency change, native client or monorepo move
is included. The next step is owned-staging authority integration and those acceptance
checks before enabling passwords/passkeys for users.

### Identity migration readiness — 1 December 2026

- [x] Correct the accounts extra-config callback so Drizzle recognizes its compound
      primary key. Generated migration `0004` enforces provider/subject uniqueness
      without changing user IDs, credentials, sessions, ledger values or receipt hashes.
- [x] Add an aggregate-only read-only repeatable-read audit of duplicate/cross-owner
      bindings, null/blank keys, missing contacts, case-fold collisions, live constraints,
      unique indexes and identity-column nullability. It makes no ready/pass decision.
- [x] Verify clean migration, duplicate/null rejection without repair, writes after a
      clean audit, concurrent links, live constraint drift and real Auth.js adapter/session
      compatibility. Preserve historical duplicate fixtures on the explicit pre-0004 schema.
- [x] Add the staging configuration and rollout runbook, including existing live-key
      reconciliation and locking, real-provider/native acceptance and cutover rollback.

Validation: **257 tests passed**, plus all **35 isolated authentication proof checks**.
Frozen installs/type checks, generated contract validation, production build and the
production database-session/sign-out smoke test passed. The
[identity readiness report](docs/audit/2026-12-01/identity-report.json) contains synthetic
clean/ambiguous audit evidence; snapshot comparison confirmed only the intended key.

Live Google/mail/staging configuration is still pending; the user will add it. The
constraint migration is supplied for reviewed rollout and has only been applied to
disposable test databases. No new login method, live schema change, identity repair,
candidate deployment, native client or monorepo move is part of this step.

### Swift and Kotlin calculation cores — 1 December 2026

- [x] Implement pure [Swift Package and Kotlin/JVM libraries](packages/README.md) for
      local INR allocation and instant/report dates, using checked integer arithmetic.
- [x] Consume the same unchanged 25 literal JSON vectors as TypeScript; preserve
      UTF-16 identity/equality, deterministic remainders, zero shares and input order.
- [x] Cover 100/101 participants, strict amount shapes, maximum products, aggregate
      safe-integer limits, conservation/permutations, Gregorian dates, millisecond
      precision, UTC year bounds and historical Kolkata offsets.
- [x] Build with an official digest-pinned Swift 6.2.1 toolchain and a checksummed
      Gradle 8.14.3 wrapper/Kotlin 2.2.21, locked dependencies and strict verification.
      Add separate native-library CI jobs alongside website/authentication checks.

Validation: **15 Swift XCTest methods** (including all 25 shared vectors), **39 Kotlin
JUnit tests** (including those same vectors), and **257 website tests passed**.
Swift release build, Kotlin library JAR, JVM 17 class-file target, root frozen install,
TypeScript, contract check, production web build and public browser smoke passed. See
[native ledger evidence](docs/audit/2026-12-01/native-ledger-report.json).

This completes the local calculation portion of N0 only. Swift validation is Linux
x86_64; Kotlin validation is JVM with Java 17 bytecode. It does not establish Xcode/iOS
SDK, Android/ART, signing, UI, storage, authentication or physical-device performance.
The website and authority are unchanged. Staging credentials/configuration remain
pending; API/identity and native application delivery gates are still open.
