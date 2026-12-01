# Native apps and monorepo plan

Proposal researched **30 November 2026 (Asia/Kolkata)**. This document plans future
work; it does not create native projects, move the web app, select an identity vendor,
or configure app-store distribution. The [authentication plan](authentication-plan.md)
owns Google, password, passkey, account-linking, and session decisions.

## Current execution order and platform design targets

The [current phased roadmap](../plan.md#current-execution-roadmap--1-december-2026)
is the execution entry point; N0–N6 below remain architectural acceptance identifiers.
As clarified on **1 December 2026**, use iOS 27 as the design target with Swift/SwiftUI,
current stable Apple libraries and system Liquid Glass controls/materials. Android uses
Kotlin/Jetpack Compose targeting Android 17, Material 3 Expressive and adaptive layouts.
Minimum OS support is a separate decision, with availability checks and accessible
fallbacks. Record exact stable SDK/toolchain versions when implementation begins.

Use [Apple's Liquid Glass guidance](https://developer.apple.com/documentation/technologyoverviews/liquid-glass),
[Android 17 guidance](https://developer.android.com/about/versions/17) and
[Compose Material 3 guidance](https://developer.android.com/develop/ui/compose/designsystems/material3).
Share brand identity and financial behavior while using each platform's navigation,
controls, text sizing and assistive technology. Measure blur/material, animation and
list costs on devices; record startup, input, scrolling, memory and network results.

Minimal signed authentication harnesses may precede full native apps to prove A0
callbacks/domain associations and the native passkey/token path. They do not close
N3 or imply a shipping native app. iOS and Android implementation may proceed in
parallel after identity/API contracts stabilize, with shared-contract edits coordinated.

## Recommendation and feasibility

Yes: keep **Next.js for web, Swift/SwiftUI for iOS, and Kotlin/Jetpack Compose for
Android in one repository**, backed by one authoritative ledger and API. Build native
navigation, forms, lists, storage, and platform integrations in each mobile app. Use
UIKit/Android Views selectively if a measured interaction needs them. React Native,
embedded web screens, and a JavaScript runtime are not part of the proposed mobile UI.

A monorepo shares development history and contracts; it does not make Swift, Kotlin,
and TypeScript one executable or one build. Expect three UI implementations, two
additional local databases/sync adapters, platform-specific accessibility work, and
independent release pipelines. That is feasible, but maintaining feature parity costs
more than the website alone. Native clients also use the same network and backend:
their language does not make a slow query or an offline connection disappear.

The first investment should be the API, identity, and synchronization boundaries.
Prove the same small financial workflow on both native platforms before implementing
every web feature. Web improvements can continue during that work. Aim for a coordinated
first public launch, while allowing each platform to ship fixes independently afterward.

Implementation progress: [native calculation libraries](../packages/README.md) now
exist under `packages/ledger-swift` and `packages/ledger-kotlin`, consuming the shared
financial/date corpus. They are partial N0 work with Linux/JVM build evidence, not
SwiftUI/Compose applications or a completed identity/native API gate. The web app has
not moved; staging authentication still awaits configuration and acceptance.

## What the repository already provides

The current app has a useful financial foundation:

- TypeScript integer-paise allocation, bounded inputs, and deterministic remainders in
  `src/lib/ledger`; server validation and transactions remain authoritative.
- Account/request receipts in `src/lib/server/idempotency.ts`. The existing key is
  `(ownerId, mutationId)`, payload hashes bind an intent to its content, and receipts
  commit atomically with the ledger write.
- An account-scoped IndexedDB mutation queue with acknowledged replay, explicit errors,
  and pending-change preservation through sign-out.
- NextAuth/Auth.js Google login backed by database sessions. Actions call `auth()` and
  Next.js cache APIs directly. These are web integration points, not a mobile API.
- Public-asset service-worker caching. Private offline snapshots and a server change
  feed are not implemented. A native shell would not supply those missing guarantees.

Preserve those invariants while extracting reusable boundaries. The existing receipt
table and ledger are assets to extend, not reasons to build a second mobile backend.

## Proposed repository layout

This is the destination of a later mechanical migration, not a tree created by this PR.

```text
apps/
  web/                         Next.js site, web session adapter, initial HTTP API host
  ios/                         Xcode app and Swift packages; SwiftUI screens
    Packages/SplitCore/         Swift money rules, repositories, sync and API adapter
  android/                     Gradle project and wrapper; Compose application
    core/                      Kotlin domain/data/network modules
packages/
  contracts/                   Versioned OpenAPI document, DTO rules and examples
  ledger-spec/                 Language-neutral rules and golden JSON fixtures
  ledger-ts/                   Pure TypeScript calculations for web/server
  server/                      Authorized application services and server-only adapters
  db/                          Drizzle schema and one migration history; server-only
  design-tokens/               Semantic colors, spacing roles and source assets
docs/                          Product, architecture, rollout and validation evidence
```

Use Bun workspaces for JavaScript packages, Swift Package Manager/Xcode for iOS, and
Gradle for Android. A lightweight root task dispatcher can invoke their commands.
Adopt a larger task orchestrator only if measured CI/build coordination justifies it;
it cannot replace Xcode or Gradle. Never expose database credentials through a package
intended for a client.

Move the web app in its own PR: update Vercel's project root, workspace installation,
environment-file location, CI working directories, TypeScript boundaries, migration
and test paths, and documentation links. Keep website URLs, authentication callbacks,
manifest/service-worker scope, and database ownership unchanged. Compare production
route/auth/offline behavior before and after the move. Creating empty `apps/ios` and
`apps/android` directories is not evidence that either app builds.

## Share contracts and behavior, keep platform UI native

| Concern                         | Shared source of truth                                | Platform implementation                                                                                                |
| ------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Ledger writes and authorization | Backend services, transactions, receipts              | Clients submit commands and display acknowledgement                                                                    |
| API shape                       | Versioned OpenAPI and explicit serialization examples | Generated Swift/Kotlin clients plus tested adapters; web can call services directly on the server                      |
| Money and allocation            | Written policy plus golden fixtures                   | Pure Swift and Kotlin ports for immediate previews; existing TypeScript implementation remains canonical on the server |
| Design                          | Brand assets and semantic tokens                      | Native text sizing, navigation, controls, gestures, focus and accessibility                                            |
| Local state and replay          | Common protocol and state-machine scenarios           | IndexedDB on web, a native persistent store on iOS, Room on Android                                                    |

Generated DTOs do not implement authorization, storage, or financial algorithms. Swift
OpenAPI Generator provides a supported client-generation path; evaluate the Kotlin
generator against the chosen HTTP/serialization stack. Pin tool versions and check
generated-code drift in CI after the contract spike. Test optional values, unknown
enum values, errors, timestamps, and authentication headers rather than trusting that
two generated clients interpret a schema identically. [Swift generation][swift-openapi]
and [Kotlin generation][kotlin-openapi] are tooling references, not dependencies added here.

Do not embed the TypeScript runtime in Swift/Kotlin to share a small calculation module.
Kotlin Multiplatform or a shared systems-language core remains an optional later ADR if
maintaining those small ports becomes a demonstrated problem; neither is required for
this design or the requested native interfaces.

### Financial compatibility across languages

Specify these details before the first native write:

- Encode money as decimal **minor-unit strings**, for example `"amountMinor": "1001"`
  with `"currency": "INR"`. Decode into checked `Int64`/`Long` and enforce the backend's
  safe bounds. Never use floating-point money, locale-formatted text, or silently rounded
  JSON numbers. Percentage weights are bounded integer basis points.
- Preserve the current largest-remainder rule, zero shares, bounds, participant order,
  and ties. Existing IDs compare by **UTF-16 code-unit order** in JavaScript; do not use
  localized sorting or a language's different default string comparison. Include
  Unicode/emoji IDs in fixtures instead of assuming every historical ID is ASCII.
- Keep validation and overflow failures consistent. Swift checked arithmetic and Kotlin
  checked operations should produce a recoverable validation result, not a UI crash.
- Use explicitly specified RFC 3339 instants, with a tested fractional-second policy.
  Preserve milliseconds needed by existing queued requests. Device-local entry and
  Asia/Kolkata report days must match `src/lib/dates.ts`, including DST gaps/folds.
- Publish golden inputs and expected saved shares for equal/percentage/exact splits,
  remainder ties, reordered participants, one-paise/max amounts, invalid sums, ledger
  reductions, legacy flags, and date boundaries. Run them in TypeScript, Swift, and
  Kotlin. Server results remain authoritative if an old client's preview differs.

## One backend with explicit request boundaries

```mermaid
flowchart LR
    Web[Next.js web] --> WebAuth[Web session adapter]
    IOS[SwiftUI iOS] --> API[Versioned JSON API]
    Android[Compose Android] --> API
    WebAuth --> Services[Authorized application services]
    API --> Verify[Verified principal adapter]
    Verify --> Services
    Services --> PG[(Postgres ledger, receipts and revisions)]
```

Initially host `/api/v1/...` in Next.js Route Handlers. A separate API deployment is an
operational choice for later load or ownership needs; it is not required by the monorepo.
Both the web action wrappers and API handlers should call application services accepting
a verified principal, validated command, and explicit dependencies. Keep framework auth,
HTTP responses, and cache invalidation at adapters. Preserve server-only protection.

Start with group membership/listing, paginated expenses, add expense, record payment,
mutation status/acknowledgement, and a consistent group snapshot. Define stable error
codes for expired authentication, forbidden membership, validation, conflict, throttling,
and temporary failure. Use bounded pages with deterministic `(date, id)` cursors; cursors
never grant authorization. Financial API mutations recheck membership independently.

The API must verify access tokens using the authority and account mapping selected by
the authentication plan. Keep web HttpOnly sessions and CSRF protections as appropriate;
do not copy browser cookies into native storage, treat Server Action transport as a
public contract, or expose Auth.js as an assumed OAuth authorization server. Resolve
identity to the existing internal user ID before applying ownership checks. A request
with conflicting cookie/bearer identities must not choose whichever succeeds silently.

Retain existing browser actions during the migration. Preserve the already-queued web
payload's normalization and receipt hash semantics: adding defaults, changing date
precision, or renaming fields must not make a committed old request replay as a new
intent. Version command adapters and test old queues/receipts through a deploy. A repeated
ID with changed content remains a conflict. Return a committed entity ID only after the
transaction commits; a local save or HTTP request start is not acknowledgement.

## Local storage and synchronization

Recommend a native repository layer that exposes local persisted state to the UI and
reconciles with the server. On iOS, start the storage spike with SwiftData if the agreed
deployment target permits it; otherwise evaluate Core Data behind the same repository
interface. SwiftData is available from iOS 17 and supports local persistence, but does
not supply this Postgres authorization/sync protocol. Do not enable an independent
iCloud ledger sync path. On Android, use Room with transactional writes and coroutines.
See [SwiftData][swiftdata], [Room][room], and Android's [offline-first architecture][offline].

For every client, require the following sequence:

1. Persist one immutable account/request ID and its versioned intent before sending.
   Save any local pending projection/outbox update atomically. Device identity is not
   the account's identity, and generating a second ID is not a retry.
2. Verify the active account, then replay eligible items with bounded retry/backoff.
   Keep the original ID through timeout, process death, server-committed/lost-response,
   expired-token and app-update cases. Validate ownership/membership again on the server.
3. On acknowledgement, reconcile the server entity and clear its outbox projection
   atomically. A following snapshot/change event must not apply the same expense twice.
4. Show pending, syncing, paused, validation/conflict, and confirmed states. Keep failed
   work inspectable. Never count a rejected local preview as committed server debt.
5. Partition stores, cursors, keys, and background work by the stable internal account.
   Sign-out stops replay and hides private snapshots across open scenes; pending work
   stays protected for its original account, consistent with the current web contract.
   Reauthentication unlocks that account's work. Never adopt another account's outbox.

Store tokens/keys through platform secure storage and protect private database files;
keep secrets out of logs, analytics and shared backups. Define protected pending-data
retention and explicit discard separately from deleting downloaded snapshots. Membership
revocation must stop replay and remove inaccessible snapshots once learned. Offline
devices cannot learn remote revocation instantly, so define offline-read expiry and
reauthentication behavior without promising immediate remote erasure.

### Server snapshots and change feed

Add these deliberately; a timestamp-only list or a client timer is insufficient:

- A repeatable snapshot contains entities and a matching revision watermark. Each
  ledger/receipt/change-event write commits together. Replaying an acknowledged request
  creates no second event.
- A practical first design is a **per-group revision incremented under a transaction
  row lock**, with per-group change cursors. This avoids assuming a global sequence
  allocated before commit is a safe commit-order watermark. Test concurrent commits and
  pagination so a late commit cannot be skipped forever.
- Define membership-list refresh, entity revisions, removals/tombstones, cursor expiry,
  and a full-resnapshot response. Bind reads to live permissions. Re-snapshotting replaces
  authorized server state while preserving pending local intents separately.
- Future editing needs expected entity revisions and explicit conflict resolution.
  Do not apply device-clock “last writer wins” to financial records. Begin native writes
  with the existing add-expense/payment commands before adding offline edits/deletes.

Synchronize promptly when the app opens, resumes, or regains a usable connection.
Background execution and push notifications are useful opportunities, not delivery
guarantees. iOS schedules refresh under system control; Android WorkManager supplies
persistent, constrained work. Keep the outbox itself in the app's database and make
interrupted workers restart safely. See [Apple background strategies][apple-background]
and [Android persistent work][workmanager].

## Native performance and validation

Build native screens with bounded, stable-ID lists and narrow state subscriptions.
Keep database queries, large JSON decoding, ledger reductions and image processing off
the UI thread; `async` alone is not proof of that. Test date input, accessibility text
sizes, reduced motion, VoiceOver/TalkBack, keyboard/safe areas, tablets and Android
window changes. Preserve the brand while following each platform's interaction patterns.

Use release/profile builds on physical devices. Record cold/warm launch, frame/hitch
timing, memory, first-use and warm expense preview, scroll/search, and reconnect/replay.
Include a lower-performance Android device and the oldest supported iPhone rather than
only simulators or a flagship. Fixture sizes should include 2/10/50/100 participants and
100/1,000/10,000 ledger events. A proposed preview goal is p95 math under 10ms for 50
people; agree launch, memory and frame budgets after the initial device measurements.

Use Instruments for SwiftUI update/hitch analysis and Android Macrobenchmark/Baseline
Profiles for measured release journeys. These tools improve a native app's implementation;
choosing SwiftUI/Compose alone does not establish a performance result.
[Apple's performance guide][apple-performance] and [Compose performance][compose-performance]
support this measurement approach. Current Bun/Chromium results do not validate native
frame rates, native storage, or a physical phone.

## Staged delivery and acceptance gates

Effort is relative: S is a focused change, M connects several components, and L spans
backend/storage/platform behavior. Estimates depend strongly on available native owners;
these are not calendar promises.

| Phase | Deliverable                                               | Effort | Reviewable gate                                                                                                                                                                                       |
| ----- | --------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N0    | Identity/API/ledger specification spike                   | M      | Authentication authority passes the separate plan's Google/password/passkey and migration checks; explicit principal contract, money/date fixtures and old receipt compatibility tests exist          |
| N1    | Mechanical monorepo move                                  | M      | Web production/auth/offline regressions and deployment-root checks pass without a behavior/schema change                                                                                              |
| N2    | Authorized API and generated client spike                 | M–L    | A native client can authenticate, list its own groups and retrieve bounded history; invalid/expired/wrong-account credentials cannot read or write another group                                      |
| N3    | iOS and Android vertical slices                           | M each | Real backend login → group → exact local preview → one expense/payment → web/native balances agree; both platforms build and run on devices                                                           |
| N4    | Persistent native outboxes and account-scoped snapshots   | L      | Process death, storage failure, upgrade, lost response, two devices, logout/account switch, expiry, revocation and cursor reset preserve intent and produce one ledger write                          |
| N5    | Shared MVP beta                                           | L      | Both native clients cover groups, invites/deep links, expenses, payments, pending review and recovery with platform accessibility/performance evidence; analytics/search scope is declared explicitly |
| N6    | Coordinated first distribution, then independent releases | M      | Signed TestFlight/Play test-track builds, backend compatibility/rollback evidence, account lifecycle/store requirements and reviewer-ready flows pass before public release                           |

N0 and the API service extraction can run while web features continue. After their
contracts stabilize, the iOS and Android vertical slices can progress in parallel. Do
not promise feature-complete simultaneous public releases before both beta gates pass.

Web deploys, iOS versions, Android version codes, database migrations, and API versions
have separate lifecycles. Support the currently released client and the agreed previous
compatibility cohort; exercise actual old builds and queued requests against the new
backend. Additive contracts should be the default. Coordinate a longer migration window
before removing fields/versions or changing receipt semantics, because app updates are
not immediate. Feature flags can hide unfinished UI but cannot excuse broken old APIs.

## Build, release and open decisions

Use path-aware CI: existing Bun/Postgres checks for web/server, contract and golden-fixture
checks when shared files change, Gradle/JVM plus emulator checks for Android, and a pinned
macOS/Xcode runner for iOS builds/tests. A shared-contract change must exercise both
clients even if their directories did not change. Keep signing material in protected
release infrastructure, outside the repository and untrusted pull-request jobs. Produce
signed Android release bundles and separately signed Apple archives through controlled
release workflows. [Xcode requirements][xcode] and [Android release builds][android-release]
describe those distinct toolchains.

| Decision to resolve during the spike             | Suggested starting position                                                                                           |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| People and platform ownership                    | Name an owner for each native client and one API/identity owner before promising ongoing parity                       |
| iOS support and persistence                      | Evaluate iOS 17+ with SwiftData; choose Core Data if older-device support is required; confirm device audience first  |
| Android minimum/target SDK and versions          | Select from the intended device audience and current store requirements; pin stable toolchains at implementation time |
| Native identity and account linking              | Follow the authentication plan; one authority and preserved internal user IDs, not separate users per login method    |
| Local backups/protection and offline-read expiry | Account-scoped protected stores, recoverable owner-bound outboxes, explicit expiry/revalidation policy                |
| First release feature set                        | Core group/expense/payment/sync workflows on both platforms; publish what is deferred rather than implying web parity |
| Distribution                                     | Web remains available; test native releases in TestFlight/Play tracks before coordinating public availability         |

No Xcode/iOS SDK build, native simulator/device test, signing or store upload was
performed for this proposal. This Linux workspace has no `xcodebuild`; iOS validation
needs the Apple toolchain on macOS. Android/native projects are not present yet, so no
native performance or build result is claimed. Store login/account-deletion and passkey
domain association requirements are tracked in the authentication plan, not assumed
solved by putting three clients in one repository.

## Primary references

Sources were checked on 30 November 2026. Architectural choices and proposed budgets
above are project recommendations, not performance or release guarantees from a vendor.

[apple-performance]: https://developer.apple.com/documentation/xcode/understanding-and-improving-swiftui-performance
[compose-performance]: https://developer.android.com/develop/ui/compose/performance
[swift-openapi]: https://www.swift.org/blog/introducing-swift-openapi-generator/
[kotlin-openapi]: https://openapi-generator.tech/docs/generators/kotlin/
[swiftdata]: https://developer.apple.com/documentation/swiftdata
[room]: https://developer.android.com/training/data-storage/room
[offline]: https://developer.android.com/topic/architecture/data-layer/offline-first
[apple-background]: https://developer.apple.com/documentation/backgroundtasks/choosing-background-strategies-for-your-app
[workmanager]: https://developer.android.com/develop/background-work/background-tasks/persistent
[xcode]: https://developer.apple.com/xcode/system-requirements
[android-release]: https://developer.android.com/build/build-for-release
