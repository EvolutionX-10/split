# Isolated authentication candidate proof

This is an **unshipped A0 experiment**, with Better Auth, OAuth Provider and Passkey
packages pinned to **1.7.29** and their own `bun.lock`. It is not imported by Next.js,
is not a production migration utility, and adds no sign-in method to the website.
The root lockfile and Auth.js/Drizzle configuration are unchanged.

## Run

Use Bun 1.3.14 and a disposable PostgreSQL 17 instance. Never provide production
data, credentials or OAuth/mail configuration. From the repository root:

```bash
docker run --rm --detach --name split-auth-proof-tests \
  --publish 127.0.0.1:55432:5432 \
  --env POSTGRES_PASSWORD=split-test-only \
  --env POSTGRES_DB=split_auth_test postgres:17-alpine
docker exec split-auth-proof-tests pg_isready -U postgres -d split_auth_test

cd experiments/auth-proof
bun install --frozen-lockfile --ignore-scripts
bun run typecheck
bun run install:browser
AUTH_PROOF_DATABASE_URL=postgres://postgres:split-test-only@127.0.0.1:55432/split_auth_test \
  AUTH_PROOF_REPORT=artifacts/report.json bun run proof:browser

docker stop split-auth-proof-tests
```

`bun run proof` omits browser checks. `AUTH_PROOF_CHROMIUM` optionally selects an
existing Chromium executable. `install:browser` first selects an executable from the
configured path, Playwright's installed browser, or system Chromium/Chrome. If none
exists it downloads the locked Playwright browser. It smoke-launches the browser and
records its version; it never invokes privileged system-package installation. A host
without browser libraries must have those installed separately. CI uses the same selector.
`AUTH_PROOF_DEBUG=1` adds numeric assertion values and stack frames, never raw auth
responses or configured database URIs. The optional report contains only test names,
durations, synthetic counts/fingerprint and token lifetime metrics.

The database setting is mandatory: there is no `DATABASE_URL` fallback. The guard
requires a literal loopback PostgreSQL host and a database name ending in `_test`;
URI query parameters and fragments are refused because `pg` can use them to override
the host, database or schema. Effective database/schema are checked before migrations.
Each run creates a random schema, loads the historical tracked SQL through `0003`
(before provider-binding uniqueness), then creates
the candidate's separate tables with its programmatic migrations. Cleanup stops the
loopback server, ends connections and drops only that generated schema, including
after initialization failures. An abruptly killed process can leave its fixture
schema; removing the disposable container removes its test database.

The current application schema declares provider-account uniqueness, enforced when
migration `0004` is applied. Historical duplicate fixtures stay pinned to the earlier schema; they do not
disable the new constraint or claim to represent a fully migrated installation.

## What it proves

- Two verified synthetic Google bindings import into candidate identities using the
  same internal IDs. Duplicate subjects and case-folded email collisions stop import;
  unknown contacts are quarantined. An injected account write failure rolls back an
  earlier user insert. Existing ledger rows and two frozen receipt hashes stay intact.
- A privileged **test-only** initial session represents an already authenticated
  imported user. It does not perform Google OAuth. Password setup is a server method
  guarded by a verified contact and a recent session. Ordinary password login then
  resolves that original ID. Wrong passwords/origins, unverified signup, reset expiry
  and reuse, old sessions after reset, and sign-out are checked.
- An in-memory mail sink captures verification/reset messages. Existing/nonexistent
  reset requests have the same response; external callback origins fail. A database
  reset limiter rejects excess requests even with forged forwarding headers. The
  loopback fixture replaces the client IP header with its actual socket peer.
- A registered public OAuth client uses S256, exact callbacks and linked resources.
  Missing/wrong verifiers, changed code bindings, redeemed-code reuse, unauthorized
  scopes/resources, wrong token type/issuer/audience/client, and mixed cookie/bearer
  identities fail. Refresh rotates; strict replay invalidates the grant family.
- Real Chromium registration/sign-in uses a virtual resident authenticator. Stale
  enrollment is rejected. A valid independently signed control succeeds, while
  consumed/wrong challenge, origin, RP hash and missing required user verification
  fail. A final valid assertion proves the credential remains usable.

The private key exported from Chromium's **disposable virtual authenticator** is held
only in memory to construct the signed controls. Neither keys, cookies, assertions,
password hashes, mail tokens nor access/refresh/ID tokens enter the report or repository.

## Decisions and limits

The candidate remains eligible for staging evaluation, not selected for production.
Notable configuration evidence:

- Disable the JWT plugin's public `/token` route and automatic session-JWT header.
  The API verifier requires `at+jwt`, the expected issuer/resource/client and scope.
- The resource allowlist retains `openid` and `offline_access` as well as
  `ledger:read`; otherwise the resource policy filters identity/refresh scopes too.
- JWT access tokens cannot be individually revoked by this provider endpoint.
  Revoking refresh prevents renewal, while a locally verified access JWT remains
  usable until expiry. The proof issues five-second tokens and observes actual expiry.
  Five seconds is a test value, not a proposed production lifetime.
- Built-in `setPassword` requires an authoritative session but does not by itself
  enforce the application's recent-proof/contact policy. The experiment's guard is
  illustrative; real Google/passkey reauthentication must satisfy staging acceptance.
- The configured password hash uses the library's default scrypt. Production cost,
  concurrency limits, breached-password checks, recovery and per-account abuse controls
  need their own measured policy. A high sign-in limit keeps functional fixtures from
  tripping default throttles; it is not a production setting.
- Old Auth.js sessions are not silently imported. This proof uses forced
  reauthentication and preserves IDs; it does not validate an operational cutover
  or rollback of issued candidate credentials/sessions.

Reset expiry is simulated by expiring the disposable verification row; JWT expiry
uses wall-clock time. Mail verification expiry/reuse and recovery/method-removal
lifecycles are not fully tested. No real Google login, mail delivery, Safari, physical
authenticator, native PKCE browser callback, direct Swift/Kotlin passkey-to-token grant,
app/domain association, account deletion or reset effects on native grants is claimed.
Financial reference preservation does not replace actual post-migration replay and
account-switch/outbox tests. No complete A0 or native-performance result is claimed.

The `testUtils` plugin supplies privileged fixture helpers without public routes.
Never copy that plugin, this fixture server, automatic migrations, synthetic import
helper or the test policies into shipping auth. See
[the results and staging gates](../../docs/authentication-proof-results.md).
