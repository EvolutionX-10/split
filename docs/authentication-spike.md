# A0 authentication spike: evidence and next proof

Research checked **30 November 2026**. This is preparation for A0 in the
[authentication plan](authentication-plan.md), alongside N0 in the
[native applications plan](native-apps-plan.md). **A0 remains incomplete.** No new
authority was installed or selected; no authentication runtime, schema, session,
production configuration, or account was changed. External login, email delivery,
native builds, and device passkeys were not exercised.

The subsequent [executable local proof](authentication-proof-results.md) now records
tested candidate results in an isolated package. The sections below retain the original
source-review findings and proposed matrix; their “not run” labels describe that earlier
research snapshot. A0 still requires the external/native acceptance gates.

The subsequent [identity-readiness runbook](auth-staging-runbook.md) covers the new
aggregate identity audit and `0004` provider-account primary-key migration. The missing
tracked constraint described below is a historical finding; the new migration supplies
it for reviewed rollout and does not establish that any live database has applied it.

## What the current installation establishes

Read-only inspection found `next-auth@5.0.0-beta.31`, `@auth/core@0.41.2`, and
`@auth/drizzle-adapter@1.11.2`. Better Auth is not installed.

| Evidence                                                                                                                                                                                                                                                                                            | Consequence for the proof                                                                                                                                                                                                                           |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/auth.ts` uses Google and the Drizzle adapter. Installed `@auth/core/src/lib/init.ts` defaults to database sessions when an adapter exists.                                                                                                                                                     | Preserve today's Google identities and explicitly design any session transition.                                                                                                                                                                    |
| Installed `@auth/core/src/lib/utils/assert.ts` rejects database sessions with Credentials only; mixed Google/Credentials can pass that assertion. The Credentials POST branch in `lib/actions/callback/index.ts` nevertheless encodes a JWT session cookie rather than creating a database session. | Passing configuration validation does not establish compatibility. Do not use cookie-encoding overrides as a migration strategy.                                                                                                                    |
| Auth.js requires the experimental WebAuthn flag; its official passkey documentation warns against production use.                                                                                                                                                                                   | A production passkey proposal needs stronger evidence than enabling that provider.                                                                                                                                                                  |
| `src/db/schema/auth.ts` contains no password, reset/verification challenge, or passkey credential table.                                                                                                                                                                                            | Adapter methods and optional default table definitions do not create deployed tables.                                                                                                                                                               |
| Tracked `drizzle/0000_mighty_skrulls.sql` creates `accounts` without a primary/unique constraint on `(provider, providerAccountId)`; subsequent tracked migrations do not add one.                                                                                                                  | Before identity import, read-only audit actual deployed constraints and duplicate provider bindings. This does **not** establish that production has duplicates; do not silently merge bindings or apply a constraint without resolving collisions. |

The current [Credentials reference](https://authjs.dev/reference/core/providers/credentials)
documents its JWT-session restriction; the
[passkey guide](https://authjs.dev/getting-started/providers/passkey) documents its
experimental status. Installed source above is the evidence for this repository's
particular mixed-provider behavior.

## Better Auth: documented capability versus unproved integration

Better Auth is a reasonable **first isolated candidate**, because its documented
TypeScript/Postgres integration can be evaluated beside this repository. That is a
research order, not an authority decision or permission to provision a live service.
Pin exact compatible package versions in the proof; current documentation alone is
not a tested dependency combination.

- **Native tokens:** the separate
  [OAuth provider plugin](https://better-auth.com/docs/plugins/oauth-provider)
  documents a code flow with S256 PKCE and public clients without a secret. This is
  the authorization-server capability; Google social login alone is not. Verify
  discovery routes, exact redirect registration, scopes, and resource binding. The
  provider guide also requires disabling the JWT plugin's `/token` route and automatic
  JWT header when used together, to prevent browser-session JWTs bypassing OAuth policy.
- **API verification:** the
  [resource-server guide](https://better-auth.com/docs/plugins/oauth-provider/resource-server)
  requires deliberate issuer/audience checks. For JWT access tokens, its example
  checks `typ: "at+jwt"`, `azp`, and required scopes. Prove that session JWTs and ID
  tokens fail at Split's API even when signed by the same authority. Do not default
  the API audience to the auth server's URL.
- **Revocation:** the
  [token guide](https://better-auth.com/docs/plugins/oauth-provider/tokens) distinguishes
  browser sessions, refresh grants, and access tokens. Locally verified access JWTs
  can remain valid until expiry after server-side revocation. Decide the acceptable
  window versus introspection; measure it. Never infer that resetting a password or
  deleting consent revokes every native grant.
- **Passwords:** [email/password](https://better-auth.com/docs/authentication/email-password)
  uses scrypt by default, with configurable hashing. Argon2id would require an explicit,
  reviewed implementation and calibrated limits. Verification/reset email callbacks
  and enumeration-safe configuration are application responsibilities. The
  [user/account guide](https://better-auth.com/docs/concepts/users-accounts) documents
  server-only `setPassword` for existing OAuth users and recommends a reset flow.
  Expose neither arbitrary account selection nor a public server-method wrapper:
  prove fresh authentication, verified recovery contact, and the same internal user ID.
- **Passkeys:** the [passkey plugin](https://better-auth.com/docs/plugins/passkey)
  requires additional storage and configured RP ID/origins. Its authenticated enrollment
  default is not proof of recent reauthentication. User verification defaults to
  preferred; configure and test required verification for the planned passwordless
  policy. Browser/Expo examples do not prove direct Swift AuthenticationServices or
  Android Credential Manager ceremonies, nor how those ceremonies obtain API tokens.
- **Migration:** the official
  [Auth.js migration guide](https://better-auth.com/docs/guides/next-auth-migration-guide)
  changes account/session fields and makes different assumptions about user fields;
  `emailVerified` changes from timestamp to boolean. Audit nullable contacts/names,
  existing provider bindings, and verification provenance. Preserve internal user IDs;
  never mark unknown contacts verified or merge accounts because emails match.

If a direct native passkey assertion produces only a browser session, the proof must
show a supported, reviewed route to a scoped native token. A custom bearer-token mint
or undocumented token-exchange grant does not satisfy this gate. Compare a managed
OIDC candidate from the authentication plan if this flow or operational ownership fails.

## Smallest useful next implementation

Create a disposable, unshipped proof with its own pinned dependencies, lockfile,
database, schema, cookie names, and test configuration. Keep it separate from the
shipping Next.js auth routes. Use synthetic users, Google-shaped provider bindings,
groups, pending commands, and committed receipts; do not copy production credentials
or personal data. Include nullable contacts and deliberately conflicting bindings.

First prove local password/session behavior, identity migration, browser WebAuthn with
a virtual authenticator, and public-client OAuth code/PKCE against a test resource.
An email sink can verify message construction, token expiry and single use. A mocked
Google response tests adapter behavior only. Neither demonstrates real Google login,
mail delivery, device biometrics, or native domain association.

Then repeat the relevant flows on an owned stable HTTPS staging origin, with actual
provider/mail test configuration and native apps. Use system-browser authorization
with PKCE as required by [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.html) and
[RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html). Keep a browser-cookie verifier
and native-access-token verifier behind one verified-principal boundary; map both to
existing Split IDs and reject requests presenting conflicting identities. Do not
implement native bearer support by accepting an Auth.js session cookie as a token.

## Candidate acceptance matrix

Every execution below is **not run** in this documentation spike. Local source review
above is complete; it is not a substitute for these tests.

| Test                               | Minimum execution and pass condition                                                                                                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing Google user adds password | Local synthetic identity, then real staging Google account. Fresh proof and verified contact attach one credential to the original ID; no duplicate account; password remains optional.                                                 |
| Verification, reset, abuse         | Email sink, then staging delivery. Expired/replayed/wrong-user links fail; public responses avoid enumeration; limits apply to login, reset, and enrollment.                                                                            |
| Web passkey                        | Virtual authenticator, then supported real browsers/devices. Registration/login preserve ID; wrong origin/RP, stale/reused challenge, missing required user verification, and another user's credential fail.                           |
| Native OAuth                       | Local protocol client, then iOS and Android system browsers. Wrong/missing PKCE verifier, reused code, bad state/nonce where applicable, and unregistered redirects fail; no embedded secret.                                           |
| API token boundary                 | Local negative tests. Reject ID/session JWTs, wrong issuer/audience/client/scope, expired tokens, and conflicting cookie/bearer principals. Valid token authorizes only the mapped user's permitted ledger operations.                  |
| Logout, reset, revocation          | Browser and native clients. Demonstrate refresh rotation/replay handling, grant/session revocation, and measured residual access-token lifetime; cached sessions must not invalidate the promised result.                               |
| Direct native passkeys             | Swift and Kotlin on associated staging apps/devices. Prove platform ceremony, verified server challenge, stable account mapping, and supported native token issuance; browser success alone fails this row.                             |
| Migration and rollback             | Disposable database dry run. Audit binding collisions/constraints, null contacts, email verification and Apple relay cases; preserve IDs and ledger/receipt references; no email-only linking. Rollback has an explicit session policy. |
| Pending work and retries           | Web plus native-command fixtures. Logout/account switch never submits user A's queue as B. Old committed web requests replay to their original receipt/entity after migration; new client normalization cannot create a second write.   |
| Method removal and recovery        | Require fresh proof, guard the final usable method, and test lost-passkey recovery. Deletion/revocation must follow the shared-ledger policy in the authentication plan; do not enable a generic cascading user delete.                 |

## Evidence needed beyond this workspace

| Requirement                                                | Why local proof cannot close it                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Owned canonical login origin/RP ID and staging counterpart | Decide durable domain ownership before enrolling real credentials. Configure explicit web origins, Apple associated domains/AASA and Android Digital Asset Links with actual app identities/signing certificates. See [Apple](https://developer.apple.com/documentation/authenticationservices/supporting-passkeys/) and [Android](https://developer.android.com/identity/credential-manager/prerequisites). |
| Google OAuth test project and allowed callbacks            | Confirm the chosen authority's real Google linking, verification claims, reauthentication behavior, and cancellation/error paths. No such flow was configured or tested here.                                                                                                                                                                                                                                |
| Mail transport and controlled test inboxes                 | Validate delivery, recovery links, failures, and bounce/abuse handling. A local sink proves neither deliverability nor mail-service operation.                                                                                                                                                                                                                                                               |
| Native build/signing tools and devices                     | `xcodebuild`, `swift`, `gradle`, `sdkmanager`, and `adb` were not on this workspace's PATH; Java was present. This is not an audit of external developer machines. Native builds, browser callbacks, passkey association and device UX remain unverified.                                                                                                                                                    |
| Operational owner and configuration review                 | Establish key rotation/backup, database migrations, rate-limit storage, monitoring, recovery, patching, and revocation policy. Managed-provider feature entitlement/cost must be checked on the actual selected offering; no purchase or deployment is proposed here.                                                                                                                                        |

A0 ends with a short decision record containing exact versions/configuration, executed
results and failures, native flow evidence, domain choices, migration/rollback dry-run
results, and an owner for operations. A failed candidate should record the missing
capability before evaluating the alternative. Principal-based ledger services and
versioned receipt-compatible commands are useful partial N0 work; they do not imply
that the authority or any native authentication flow has passed A0.
