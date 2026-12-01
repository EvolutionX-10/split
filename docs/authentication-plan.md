# Authentication across web, iOS, and Android

Proposal researched **30 November 2026 (Asia/Kolkata)**. This document adds no login
method, migration, identity-service dependency, or production credential. It complements
the [native applications plan](native-apps-plan.md).

Use the [current phased roadmap](../plan.md#current-execution-roadmap--1-december-2026)
for execution order. A0–A4 below remain authentication acceptance identifiers; minimal
signed native auth harnesses may prove A0 callbacks/associations before full app delivery.
Web passkey acceptance and direct native passkey/token acceptance remain distinct gates.

## Recommendation

Keep Google, let existing users optionally add a password, and make passkeys the
preferred quick sign-in method on supported devices. Every method must open the same
Split account, groups, balances, and saved changes. A Google user must not have to create
a second account to set a password or register a passkey.

Use **one authentication authority** for all three clients, behind a small Split
authentication adapter. Preserve Split's existing internal user IDs. Prove the authority,
account migration, and native flows in an isolated environment before changing the live
Google integration. Select the authority in phase A0; this plan does not assume that
enabling two Auth.js providers solves the whole problem.

| Candidate                                                 | Why evaluate it                                                                                                                                                           | Proof required before choosing it                                                                                                                                                                                                               |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Self-hosted Better Auth                                   | Its official documentation covers email/password, passkeys, an Auth.js migration, and an OAuth/OIDC provider plugin. It fits the existing TypeScript/Postgres deployment. | Preserve IDs and existing Google links; verify exact package versions, session revocation, email delivery, public native clients with PKCE, and passkey/recovery behavior. Establish who owns patching, keys, abuse controls, and availability. |
| Managed OIDC authority                                    | Reduces identity-service operations. Auth0 is a concrete comparison candidate with documented native passkey APIs.                                                        | Verify Google/Apple/password/passkey coverage, native assertion and enrollment flows, account linking, stable custom domain/RP ID, export/migration options, revocation, actual pricing, and required features in the selected plan.            |
| Extend current Auth.js with a separate credential service | Preserves more of today's integration initially.                                                                                                                          | Requires an explicit session strategy and a separate native token authority. It creates more authentication boundaries to maintain; use only if the first two candidates fail a documented constraint.                                          |

Suggested decision rule: prefer a qualified managed authority when low operational load
is the priority and its verified cost/control fit is acceptable. Prefer a qualified
self-hosted Better Auth deployment when keeping the authority in this repository is the
priority and operational ownership is available. Both are feasible directions; direct
native passkey support is a pass/fail criterion, not an assumed consequence of OIDC.

## What the repository has today

- `src/auth.ts` configures only Google and the Drizzle adapter. The adapter selects
  database sessions; `src/db/schema/auth.ts` contains users, provider accounts, and sessions.
- There is no password hash, password-reset/verification delivery flow, or application
  passkey-credential table in the checked-in schema. Adding an adapter dependency does
  not create its optional tables in the deployed database.
- The installed `next-auth@5.0.0-beta.31` Credentials callback issues JWT session cookies.
  The official Credentials reference describes its JWT-session restriction. Mixing it
  into this database-session setup needs a real migration design, not cookie overrides.
- Auth.js's own passkey provider is still documented as experimental and not recommended
  for production. A maintained WebAuthn library can verify ceremonies, but does not supply
  account recovery, session management, native OAuth, or all abuse controls by itself.
- Auth.js currently acts as an OAuth client to Google. It is not automatically the
  authorization server that issues native API tokens.
- Offline requests and receipts already use stable internal `ownerId` values. Logout
  preserves pending work and locks stale account views. These properties must survive
  an authentication migration.

These findings were checked against both the installed Auth.js source and the current
[Credentials](https://authjs.dev/reference/core/providers/credentials),
[session](https://authjs.dev/concepts/session-strategies), and
[passkey](https://authjs.dev/getting-started/providers/passkey) documentation. In
particular, a mixed Google/Credentials configuration passing a configuration assertion
does not prove that it produces compatible database sessions.

## The account and user experience

Profile gains a **Security** area with sign-in methods, passkey management, recovery,
active sessions/devices, and sign-out controls. Passwords remain optional. Registration
and recovery must work without forcing a passkey-capable device or a Google account.

| User action                            | Proposed behavior                                                                                                                                                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing Google user adds a password   | Require recent proof of the existing account, establish a verified contact for password login/reset, then attach the credential to the existing internal user. Do not assume historical `emailVerified` values are populated. |
| Existing user adds a passkey           | Require recent authentication, create a challenge bound to that user and action, and register a new credential after OS confirmation. Offer a recognizable label and another recovery method.                                 |
| New user registers with email/password | Verify the email contact and establish the password credential before enabling normal authenticated use. A pre-existing email must lead to account recovery or explicit linking, not an automatic merge.                      |
| User signs in with a passkey           | Offer conditional/autofill sign-in where supported and an explicit passkey action. Map the verified credential ID/user handle to the account on the server. Cancellation returns to other choices.                            |
| User adds another provider             | Prove control of the signed-in Split account and complete a fresh, bound provider flow. Store a unique issuer/provider-and-subject binding.                                                                                   |
| User removes a method                  | Require recent authentication. Prevent removing the last usable sign-in/recovery path; handle simultaneous removals transactionally.                                                                                          |
| User loses a device                    | Use another registered passkey, a retained provider/password, or a previously established recovery path. Recover the same account, then revoke lost-device sessions/credentials.                                              |

Use `(issuer, subject)` or the provider's documented stable account identifier for
identity bindings. A verified email is useful contact information, not permission to
merge two accounts. Do not enable email-only automatic linking, including for Apple
private-relay addresses. Changing an email must not change ledger ownership. Google
passkeys authenticate the user's Google account; they do not automatically register a
first-party Split passkey.

Proposed logical records are identity bindings, optional password credentials, passkey
public credentials, verification/reset challenges, session/refresh-token families, and
security events. Their physical tables depend on A0's authority. Provider subjects and
authentication emails must not replace existing user IDs in expenses or receipts.

## Passwords and recovery

Treat password setup as a complete credential lifecycle: verification, sign-in, change,
reset, revocation, delivery failures, and recovery. Adding an alternative password makes
the password path relevant even when a user also has a strong passkey.

- Prefer the chosen authority's maintained password implementation. If Split operates
  the credential store, use a maintained Argon2id implementation and benchmark its cost
  on the actual deployment. OWASP currently lists 19 MiB, two passes, and parallelism one
  as one minimum configuration; tune upward where practical. Do not use a fast general
  hash or encrypt recoverable passwords. Review a library's defaults rather than assume
  they use Argon2id. OWASP also documents suitable scrypt alternatives.
- Suggested password-only policy is at least 15 characters, support for long passphrases
  of at least 64 characters, password-manager paste/autofill, and breached-password
  screening. Avoid arbitrary composition rules and periodic forced changes without cause.
  Bound input and hashing concurrency to prevent resource exhaustion.
- Apply shared, durable throttling to password attempts, signup, enrollment, verification,
  and recovery. Combine account and network signals without allowing a simple account
  lockout denial of service. Return generic login/recovery results and avoid timing-based
  account discovery. Record security events without secrets or full credentials.
- Use random, expiring, single-use reset/verification challenges, stored as protected
  digests and consumed atomically. Allowlisted HTTPS callback/deep-link destinations
  prevent reset-link redirection. Do not sign a user in merely because they requested a
  reset. Notify them after sensitive changes and revoke relevant sessions after recovery.
- Configure a real transactional-mail sender, domain authentication, retries, delivery
  monitoring, and production callback URLs before enabling email signup/reset. Until
  then, retain the working Google route; do not display an unusable password-reset flow.

The policy follows the [OWASP password-storage][password-storage],
[authentication][authentication], and [recovery][recovery] guidance. Recovery codes or an
equivalent reviewed recovery flow should be available before permitting passkey-only
accounts. Store recovery-code digests, require confirmation that the user saved them,
and never substitute knowledge questions for proof of account ownership.

## Passkeys across the three clients

| Client         | Platform surface                                                                             | Required verification                                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Next.js web    | Browser WebAuthn / conditional UI, with feature detection and password/provider alternatives | HTTPS origin, expected RP ID, one-use server challenge, credential public key, user verification, and signature checks |
| Swift iOS      | AuthenticationServices passkey APIs; system authentication browser for OAuth                 | Associated Domains entitlement and a correct `webcredentials` AASA entry for the chosen RP domain                      |
| Kotlin Android | Credential Manager                                                                           | Correct Digital Asset Links, package identity, and production app-signing certificate association                      |

Choose an owned, stable production login hostname and RP ID **before enrollment**.
Use separate staging credentials/data and stable staging domains; changing deployment
preview URLs are unsuitable production relying parties. Two coherent layouts are:

1. A canonical login origin such as `auth.example.com`, with web and OAuth clients
   redirecting there. Passkey conditional UI runs on that origin. Native association
   files and credentials target that RP.
2. Inline ceremonies on approved web origins with a deliberately chosen common parent
   RP ID, if the authority supports it. Review every trusted subdomain and native origin.

A page at `app.example.com` cannot simply use its sibling `auth.example.com` as its RP
ID. Do not broaden the RP to every subdomain without reviewing that trust boundary.
Prove the chosen authority can serve the association files at its custom hostname.
Treat RP/domain migration and credential export as product decisions: passkeys cannot
be assumed to move to an unrelated domain or authority automatically.

Require user verification for the intended passwordless flow and discoverable credentials
where needed for account selection. Prefer privacy-preserving attestation defaults.
Use maintained verifier behavior for counters and backup state: synced credentials may
not behave like a single hardware key with a strictly increasing counter. Never store
private keys or infer that all passkeys synchronize across vendors/devices.

Keep several named credentials per account, with enrollment/removal activity. A removal
revokes server acceptance of that credential; deleting a credential from Split and
deleting it from a password manager are separate operations. A local Face ID/Touch ID or
Android biometric unlock can protect stored session material; it is not independent
proof of identity to the server. Passkey authentication supplies the verified assertion.

Apple's [passkey overview][apple-passkeys] and Android's
[architecture][android-passkeys]/[association prerequisites][android-association] explain
the platform links. Those associations, production signing identities, and cross-device
flows require real-device testing; this Linux environment cannot establish iOS support.

## Native sessions and the API boundary

Use Authorization Code with **S256 PKCE** and a system authentication browser for native
OAuth/OIDC, following [RFC 8252][native-oauth] and [RFC 9700][oauth-security]. A client ID
is public; do not embed a confidential client secret in an app. Register exact callback
destinations and validate state, nonce, issuer, audience, and the code transaction. Prefer
verified universal/app links where supported. Avoid embedded WebView login and the
resource-owner password grant.

Direct AuthenticationServices/Credential Manager passkeys are a separate capability
gate. Prove registration/assertion verification and conversion into the authority's
supported API session/token flow. Generic OIDC support does not imply a native passkey
grant. A browser-based passkey sign-in inside the system auth session is a sound initial
OAuth path; it does not prove the direct native ceremony is implemented. Do not invent a
token-exchange shortcut just to make an SDK demo work.

| Concern                 | Proposed boundary                                                                                                                                                                                                                   |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web authentication      | Secure, HttpOnly, appropriately scoped session cookies; CSRF/origin protection on mutations. Keep bearer/refresh credentials out of browser localStorage.                                                                           |
| Native authentication   | Short-lived access credentials and a reviewed rotating refresh/session mechanism. Store refresh secrets in iOS Keychain / Android Keystore-backed secure storage; keep access credentials in memory when practical.                 |
| API identity            | A verified principal maps authority subject to Split `userId`. Validate token issuer, audience/resource, expiry, signature/keys and revocation policy. Never treat an ID token or an unverified decoded JWT as an API access token. |
| Conflicting credentials | If a request supplies conflicting cookie and bearer identities, reject it. Do not fall back from an invalid bearer to an unrelated ambient cookie.                                                                                  |
| Authorization           | Each endpoint checks current group membership and permissions independently. API routes are excluded from the current proxy matcher, so the proxy cannot provide this protection.                                                   |
| Revocation              | Track device/session families, refresh reuse and key rotation. Define bounded access-token validity, session revocation, and account-wide security resets in A0. A local sign-out alone does not revoke other devices.              |

All adapters call the same authorized ledger services. Keep request IDs, receipt
ownership, and canonical payload hashes compatible with existing queued web requests.
An expired session pauses replay. Signing out or changing accounts locks private UI and
leaves pending changes owned by their original user. Reauthentication through a new
method must resume that same identity, not adopt another user's queue. Following suspected
account compromise, require review of pending financial work before automatic replay.
Native offline sign-out should clear local session access immediately and explain that
remote revocation waits for connectivity; queued work remains recoverable only by its
owner. The existing web logout behavior must not regress during migration.

## Store distribution and account deletion

Apple's [current review guidelines][apple-guidelines] require an equivalent
privacy-preserving login option for relevant apps using social login, with stated
exceptions. For this consumer Google-login app, plan Sign in with Apple unless review
of the final design establishes an applicable alternative/exception. Adding a password
or a passkey does not automatically prove the Google-login design meets guideline 4.8.
Both Apple's account-creation rules and [Google Play's deletion requirements][play-deletion]
make an accessible deletion flow part of the store release scope; Play also needs the
external web deletion-request resource. Recheck the current policies at submission.

Design deletion separately from logout, removing a login method, or disabling an account.
Require recent proof, revoke sessions/refresh credentials and linked tokens as appropriate,
delete authentication secrets and private profile data, and communicate completion.
Apple token revocation belongs in the Sign in with Apple deletion flow. The release
needs reviewer-accessible accounts or a real isolated demo, not a production auth bypass.

Do not implement deletion as `DELETE FROM users`: current financial foreign keys and
receipt cascades need deliberate migration. Preserve other members' legitimate shared
ledger history without silently erasing balances, and prevent old IDs/identity bindings
or pending requests from being reused for a new account. Define minimal pseudonymous
ledger actors, receipt/tombstone retention, anonymization, and the disclosed retention
policy together. Outstanding debt must not become an indefinite obstacle to initiating
account deletion. Resolve the actual privacy/retention policy before the store release;
this document does not assert that all financial data may be retained forever.

## Delivery phases and acceptance gates

| Phase                            | Reviewable result                                                                                                                                                          | Gate                                                                                                                                                                                                                               |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A0 — authority and domain proof  | An ADR chooses the authority, production/staging login origins/RP IDs, session/token lifetime and revocation strategy, email sender, account linking, and recovery policy. | Demonstrate Google → add password → passkey login on one unchanged internal ID; prove native PKCE, a direct native passkey flow or an explicit staged browser path, session revocation, and migration rollback in disposable data. |
| A1 — account/session foundation  | Add reviewed additive identity/credential/session schema and authentication adapters, preserving current ledger user IDs and Google links.                                 | Existing Google sessions/queued changes have a defined migration path. No destructive schema reset or email-only merge; security and account-switch regressions pass.                                                              |
| A2 — optional password lifecycle | Deliver setup, email verification, login, change/reset, notifications, throttling, and session controls.                                                                   | Real test email delivery and expired/replayed token cases pass; enumeration, concurrent reset, last-method removal and failed delivery are tested.                                                                                 |
| A3 — passkey lifecycle           | Deliver create/sign-in/list/rename/remove, browser autofill where supported, fallback and recovery UX.                                                                     | Real web/iOS/Android credentials verify against the intended RP; canceled prompts, missing authenticators, replay, wrong origins, invalid UV and lost-device recovery pass.                                                        |
| A4 — native/release integration  | Ship the native API adapter and selected native sign-in surfaces; finish Apple login/deletion/privacy/reviewer access.                                                     | Web/native account identity, token rotation/reuse, cross-device linking and store flows pass. Native platform feature parity is tracked in the companion plan.                                                                     |

A0 can begin before the monorepo folder move. A1/A2/A3 are separate implementation PRs;
credentials, provider configuration and email infrastructure are choices to make during
that work, not prerequisites for approving this planning document. Keep the current
working Google login available until the replacement paths meet their gates.

The cross-client test matrix must include the following, with results recorded per
browser/OS rather than inferred from desktop emulation:

- Google, optional password, and passkey logins resolve to one existing ID; verified-email
  collisions and Apple private-relay addresses cannot hijack or silently duplicate it.
- Fresh authentication is needed to add/remove credentials or alter recovery; concurrent
  last-method removals cannot lock out the account. Reset/recovery revokes the intended
  sessions and old challenges; wrong issuer/audience and stale bearer tokens fail.
- RP/origin/app-association mismatch, debug vs production Android signing certificates,
  reused challenges, UV failure, synced-key counters, canceled prompts and unavailable
  passkeys are handled without accidental signup or a stuck login screen.
- Two accounts, two tabs/devices, offline pending expenses, expired auth, logout, refresh
  reuse and account recovery preserve ownership and duplicate-safe replay.
- Keyboard/autofill, VoiceOver/TalkBack, large text, device PIN fallback and physical
  iOS/Android passkey creation/login work. Deleting an account revokes access without
  rewriting other users' financial history or reassigning old pending changes.

## Research and implementation limits

These are architecture proposals, not verified integrations. No authority was provisioned,
real email sent, password stored, or passkey enrolled during this planning task. Provider
features, versions, terms and store rules must be checked again in A0 and at release.
The installed-source findings describe the repository's current Auth.js beta, not every
possible future release or custom adapter.

Further primary references:

- [Better Auth migration][better-migration], [passwords][better-password],
  [passkeys][better-passkey], and [OAuth/OIDC provider][better-oauth]. Its provider plugin
  documents PKCE and public-client support; this is a candidate capability, not a completed
  native security review or proof that a direct native passkey grant exists.
- [Auth0 passkeys][auth0-passkeys] documents native and web options. Selection still needs
  a real tenant/version/feature/cost check and preservation of the existing account IDs.
- [SimpleWebAuthn server][simplewebauthn] explains server verification and credential
  storage. It is a verifier option, not a complete substitute for the authority above.

[password-storage]: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
[authentication]: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
[recovery]: https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html
[apple-passkeys]: https://developer.apple.com/documentation/authenticationservices/supporting-passkeys/
[android-passkeys]: https://developer.android.com/identity/passkeys/architecture
[android-association]: https://developer.android.com/identity/credential-manager/prerequisites
[native-oauth]: https://www.rfc-editor.org/rfc/rfc8252.html
[oauth-security]: https://www.rfc-editor.org/rfc/rfc9700.html
[apple-guidelines]: https://developer.apple.com/app-store/review/guidelines/
[play-deletion]: https://support.google.com/googleplay/android-developer/answer/13327111
[better-migration]: https://better-auth.com/docs/guides/next-auth-migration-guide
[better-password]: https://better-auth.com/docs/authentication/email-password
[better-passkey]: https://better-auth.com/docs/plugins/passkey
[better-oauth]: https://better-auth.com/docs/plugins/oauth-provider
[auth0-passkeys]: https://auth0.com/docs/authenticate/database-connections/passkeys
[simplewebauthn]: https://simplewebauthn.dev/docs/packages/server
