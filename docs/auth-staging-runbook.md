# Authentication staging runbook

Prepared **1 December 2026**. The website still uses Auth.js with Google and database
sessions. The identity audit and accounts uniqueness migration add **no new sign-in
method**. Better Auth remains an unshipped candidate; the
[local proof results](authentication-proof-results.md) do not establish real Google,
mail, Safari, or native-device acceptance. Follow the
[authentication plan](authentication-plan.md) and [native plan](native-apps-plan.md).

## Configuration inventory

Record the staging owner, deployment revision, database/schema, stable HTTPS origin,
Google test project/client, intended RP ID, mail sender, and recovery contact. Keep
secret values in the deployment secret store, separate from production; evidence and
issues should contain configuration names and sanitized outcomes only.

| Configuration       | What to prepare                                                                                                                                                                                                                                                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Existing website    | `AUTH_URL` and `NEXT_PUBLIC_APP_URL` must identify the intended stable staging origin. `DATABASE_URL` must identify a separate staging database. Set staging-only `AUTH_SECRET`, `AUTH_GOOGLE_ID`, and `AUTH_GOOGLE_SECRET`; these are existing shipping variable names.                                                                      |
| Candidate authority | **Proposed names only:** `BETTER_AUTH_URL` and `BETTER_AUTH_SECRET`. A future integration must explicitly wire Google configuration, potentially reusing `AUTH_GOOGLE_ID`/`AUTH_GOOGLE_SECRET`. Setting these candidate variables does not change today's website.                                                                            |
| Mail                | Verify an owned sender/domain and its required SPF/DKIM/DMARC configuration, approved test recipients, transport access, bounce/failure visibility, and delivery limits. No mail adapter or sender/credential variable is wired in the shipping app; define the exact names with that adapter rather than setting assumed `MAIL_*` variables. |
| RP/origins          | Choose a durable staging RP domain and explicit trusted web origins. Keep staging credentials separate from the production RP and data. Changing preview deployment URLs must not change the enrolled RP. Record the future production domain decision before public enrollment.                                                              |
| Native association  | Record the iOS Team ID/bundle ID/Associated Domains and Android package/signing-certificate fingerprints. Staging app identities and association files must agree. This prepares configuration; it does not create native projects.                                                                                                           |

For Google, configure a **Web application** OAuth client for the server callback,
the consent-screen audience/test users, and exactly:

```text
<stable-staging-origin>/api/auth/callback/google
```

That is today's default callback and the candidate's documented default when mounted
at `/api/auth`; verify the deployed implementation before registering it. Register
the exact origin separately wherever Google requests an authorized JavaScript origin;
it is not a replacement for the full callback URI. Do not substitute a native app
callback: native public clients authorize with Split's authority, which handles its
own Google callback. No Google client secret belongs in an iOS/Android binary.

There is no candidate staging deployment command yet. Keep
[`experiments/auth-proof`](../experiments/auth-proof/README.md) local and disposable:
do not add live Google/mail credentials, point it at staging, or relax its loopback
database guards. A separate reviewed integration must replace its fixture helpers,
automatic migrations, mail sink and functional-test policies before staging exposure.

## Read-only identity preflight

Run [`scripts/audit-identities.sql`](../scripts/audit-identities.sql) before the
accounts migration, again afterward, and before a future identity import. Configure
a libpq service named `split_staging_audit` outside the checkout for the intended
database and schema/search path, using a role with read access only. The service
must follow the database host's TLS requirements. The example service name is an
operator connection profile, not an application environment variable.

From the repository root:

```bash
PGSERVICE=split_staging_audit \
  PGOPTIONS='-c default_transaction_read_only=on' \
  psql -X --set ON_ERROR_STOP=1 --file scripts/audit-identities.sql
```

The script uses a read-only repeatable-read transaction and the caller's search path.
First confirm its resolved `accounts`/`users` relations are the intended ones. Review
the aggregate duplicate/cross-owner/null/blank binding and contact-collision counts,
column nullability, constraints and unique-index metadata. It prints no emails,
provider subjects, user IDs, tokens or session rows. A successful command is **not**
an automatic ready/pass verdict.

- Duplicate `(provider, providerAccountId)` bindings stop the uniqueness rollout,
  including repeated rows pointing to the same user. Investigate provenance and
  ownership; never delete or merge rows just to make the migration pass.
- Null/blank binding keys and unexpected nullability require review. Missing or
  ambiguous contacts and case-folded email collisions require an explicit import
  policy; quarantine unresolved identities without inventing verified contacts or
  assigning an account by matching email.
- Inspect the actual primary/unique constraints, key columns, validity, and partial
  predicates. An equivalent existing primary key can make the plain migration fail;
  an incompatible one requires a reviewed reconciliation. A partial or invalid unique
  index is not proof of complete binding uniqueness. Do not drop unknown constraints.

Apply [`drizzle/0004_unique_provider_accounts.sql`](../drizzle/0004_unique_provider_accounts.sql)
only through the reviewed database migration process after the preflight and a
tested backup/restore procedure. It adds `accounts_provider_providerAccountId_pk`;
it does not import candidate identities or repair historical rows. Schedule its
locking scan/write blocking and choose bounded lock/statement budgets from measured
staging behavior. Concurrent writes can invalidate an earlier clean audit; the
constraint must fail safely rather than trigger automatic cleanup.

Afterward, rerun the audit, confirm the actual key and unchanged ownership/counts,
and exercise existing Google login on staging. For databases created with `db:push`,
reconcile live constraints and migration history before applying tracked SQL. Do not
use `db:push`, a reset, or the candidate's automatic migrations as a rollout shortcut.

## Remaining acceptance gates

Execute these after a separate candidate staging integration exists. Record the
revision, package versions, browser/OS/device, sanitized identity mapping, expected
result, actual result, and relevant timestamps. Keep credentials and raw OAuth,
WebAuthn and mail-link payloads out of reports. Until executed, every row is pending.

| Gate                                  | Required staging evidence                                                                                                                                                                                                                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google → password → passkey           | Use a real Google test account with an existing internal ID and ledger. After fresh authentication, optionally set a password and enroll a real passkey. Independently log out/in through all three methods; the same ID, groups, balances and receipt namespace must resolve each time. No new account or email-only merge. |
| Reauthentication and method lifecycle | A stale session cannot add/remove methods. Test cancellation, a different Google account, a different user's credential, credential naming/removal, final-method protection, lost-device recovery, and contact changes. Retaining Google remains an option.                                                                  |
| Mail and password recovery            | Prove verification before unverified signup login; verification/reset link expiry, single use and wrong-account rejection; mail failure/delay/bounce and safe resend; indistinguishable public responses and rate limits. Measure password hashing under concurrent load.                                                    |
| Real passkeys                         | Test supported Chromium, Safari/iOS and Android surfaces with the intended RP, required user verification and configured origins. Include canceled prompts, unavailable authenticators, device-bound/synced recovery limits, and a second credential/device. The virtual-authenticator proof does not close this gate.       |
| Native OAuth and tokens               | On Swift/Kotlin devices, use the system browser and S256 public clients with exact callbacks. Verify app/domain association, cancellation, code interception/replay rejection, scoped API access and stable internal IDs. Never accept Google/ID/session tokens as Split API access tokens.                                  |
| Direct native passkeys                | Prove AuthenticationServices/Credential Manager ceremonies and a supported path from the verified assertion to scoped API tokens. Otherwise explicitly stage a system-browser passkey path and leave direct-native completion open; do not invent a token-exchange grant.                                                    |
| Session/grant lifecycle               | Test password reset, sign-out, device removal, admin/account revocation and refresh replay against both browser sessions and existing native grants. Measure residual access-token validity and key rotation. A successful browser-session reset does not establish native grant revocation.                                 |
| Ledger/outbox compatibility           | Replay actual queued web commands and frozen committed receipts before/after migration; keep owner/request IDs, payload hashes and original entity results. Account switches and conflicting cookie/bearer identities must fail safely; unsynced work remains recoverable under its original owner.                          |

Once native associations are deployed, inspect the **public** files below and then
validate them on the signed apps/devices. These commands do not configure association:

```bash
staging_origin='https://auth-staging.example.org' # Replace with the chosen owned origin.
curl --fail --silent --show-error --dump-header - \
  "$staging_origin/.well-known/apple-app-site-association"
curl --fail --silent --show-error --dump-header - \
  "$staging_origin/.well-known/assetlinks.json"
```

Expect the intended JSON with HTTP 200, no authentication wall or redirect, and the
correct app identities. AASA needs the intended `webcredentials` association; Android
credential sharing needs `delegate_permission/common.get_login_creds`, with App Links
association separately matching the selected HTTPS callback design. Merely fetching
JSON does not prove platform acceptance.

## Cutover and rollback rehearsal

Before changing live auth, rehearse on representative sanitized data: restore a backup,
audit/import without changing internal IDs, and exercise concurrent Google/account
writes under a documented fence or reconciliation procedure. Decide old Auth.js
session handling explicitly; the local proof forces reauthentication and does not
convert old cookies. Recheck pending work after that reauthentication.

Revert the staging deployment and demonstrate access through the retained Google path,
correct ledger/receipt ownership and preserved queues. Account for credentials,
sessions and grants issued after cutover, users who have only candidate methods,
password changes, and revocation state. Rolling back code alone must not silently
reactivate invalidated sessions or strand those users. Preserve additive records
until the recovery/retention policy permits cleanup; do not delete financial owners,
receipts or new credentials as a rollback shortcut.

Close A0 only with the documented authority/domain decision, executed acceptance and
rollback evidence, and an operational owner for keys, mail, abuse controls and recovery.
Account deletion/shared-ledger policy and applicable Apple/Google Play login/deletion
requirements in the authentication plan remain release gates.

Primary configuration references:
[Google callbacks](https://developers.google.com/identity/protocols/oauth2/web-server),
[candidate Google configuration](https://better-auth.com/docs/authentication/google),
[candidate secret/base URL](https://better-auth.com/docs/installation),
[Apple passkeys](https://developer.apple.com/documentation/authenticationservices/supporting-passkeys/),
and [Android association](https://developer.android.com/identity/credential-manager/prerequisites).
