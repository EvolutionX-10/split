# Local authority proof results

Executed **30 November 2026** against Better Auth, OAuth Provider and Passkey
**1.7.29**, Bun 1.3.14, PostgreSQL 17 and local Chromium. The executable experiment
is in [`experiments/auth-proof`](../experiments/auth-proof/README.md), with its own
exact dependencies, lockfile, type check and CI job. The shipping app still uses
Auth.js/Google; no production auth route, schema or dependency changed.

## Evidence

**35 proof checks passed**, alongside all **245 shipping regression tests**. Root
and experiment frozen installs/type checks, the generated contract check, production
web build, and public production-browser smoke passed. The
[audit report](audit/2026-11-30/auth-proof-report.json) preserves the sanitized local
results. CI independently runs the experiment against its own PostgreSQL service and
available Chromium, and uploads a report containing no auth secrets. Its setup selects
an existing browser or downloads Playwright's browser without requesting system privileges.

| Area                 | Executed result                                                                                                                                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Isolation            | Mandatory explicit local test database; URI overrides refused; effective database/schema checked; generated schema removed before report publication.                                                                                      |
| Import               | Two verified synthetic Google bindings preserve existing IDs. Duplicate subjects, folded-email collisions and missing contacts do not merge. A later account-write failure rolls back an earlier user insert.                              |
| Ownership            | Candidate sessions resolve the same ledger/receipt owner. Original financial rows and frozen receipt hashes remain unchanged. Old Auth.js cookies are not adopted.                                                                         |
| Passwords            | Guarded setup on the original identity; normal password login; verification before signup login; wrong passwords/origins rejected. Reset tokens expire and are single-use, revoke existing browser sessions, and disable the old password. |
| Recovery/abuse       | Local mail sink; indistinguishable existence responses; callback-origin enforcement; database-backed reset throttle ignores forged forwarded IP headers.                                                                                   |
| OAuth                | Public client without embedded secret; discovery; exact redirect, S256, code/client/resource binding, one-use code, issuer/audience/client/scope/token-kind enforcement.                                                                   |
| Credential confusion | Wrong identity in a verified cookie conflicts with the bearer principal. Invalid supplied credentials cannot fall back to another valid credential. Session cookies and session/ID JWTs fail as API access tokens.                         |
| Token lifecycle      | Refresh rotates and strict replay invalidates its family. Refresh revocation prevents renewal. Actual access-JWT expiry is observed.                                                                                                       |
| Passkeys             | Real browser enrollment/login with a virtual resident authenticator preserves the ID; stale enrollment fails. Accepted signed controls isolate challenge/replay/origin/RP/user-verification rejection cases.                               |

The local workspace blocked the Playwright browser-download domains with HTTP 403.
Local ceremonies therefore used installed Chromium via `AUTH_PROOF_CHROMIUM`;
the actual version is in the report. CI records its selected browser version separately;
neither establishes a real phone or Safari result.

## Findings that affect implementation

1. **Resource scopes affect identity and refresh tokens too.** The tested resource
   allowlist includes `openid`, `offline_access` and `ledger:read`. Filtering out the
   first two changes issuance/refresh behavior despite the original request scopes.
2. **Browser-session JWTs must stay out of the API.** Disable `/token` and automatic
   session-JWT response headers; require `typ: at+jwt`, the intended issuer/resource,
   first-party client and scopes. A same-key, otherwise compatible session JWT is a
   positive-control signature check followed by a token-kind rejection.
3. **Revocation has a measurable access-token window.** The provider rejects
   individual JWT-access-token revocation as unsupported. Revoking refresh does not
   invalidate local verification of an issued JWT. The proof uses five-second access
   tokens and waits for actual expiry; this is not a production lifetime proposal.
   Choose bounded expiry versus an online session/grant check explicitly in staging.
4. **Password setup needs an application policy.** The server-only library method
   requires an authoritative session; the proof adds verified contact and recent
   session checks. Real reauthentication evidence still needs staging validation.
5. **Import is not email linking.** Duplicate bindings and ambiguous contacts require
   review. Null/unproven contacts are quarantined, not assigned invented or verified
   emails. The experiment's narrow helper is not a production migration script.

Default scrypt runs successfully but has no production cost/concurrency calibration.
The sign-in limit is deliberately high for functional fixtures; only the configured
reset limit is exercised as an abuse-control proof. Production limits need account,
network and distributed-load design. No email service was contacted.

## Decision and remaining A0 gates

**Continue evaluating Better Auth on owned staging; do not replace live auth yet.**
The tested versions pass these local protocol/browser checks. This is a conditional
candidate result, not a production-authority selection or a completed A0/N0 gate.

- Choose durable login/RP origins and the operational owner; configure actual Google
  callbacks and a mail sender. Prove Google → add password → passkey on the same ID,
  fresh reauthentication, delivery/recovery failures and cancellation.
- Prove Swift/Android system-browser PKCE callbacks and domain/app association on
  devices. Direct native passkey assertions still need a supported scoped-token path;
  a browser-session passkey login does not supply that path automatically.
- Exercise concurrent cutover/rollback and session policy on a representative sanitized
  migration. This run proves import-transaction rollback and reference preservation,
  not rollback of issued credentials, actual old queue replay or account-switch behavior.
- Test verification-link expiry/reuse, alternate-user credentials, method removal,
  lost-device recovery, deletion/shared-ledger policy, and password-reset effects on
  already-issued native grants. Do not infer those outcomes from browser-session reset.
- Review token storage, key rotation, revocation windows, deployment limits, durable
  throttling and operational monitoring before exposing the native HTTP API.

Reset expiry here is simulated by expiring a disposable verification row. The initial
imported Google session uses privileged test helpers; neither that fixture nor the
in-memory mail sink proves the corresponding external service. Passkey keys remain
in process and exist only in the disposable virtual authenticator. The shipping
application never imports the experiment or those helpers.

The subsequent [identity-readiness runbook](auth-staging-runbook.md) adds the read-only
audit and reviewed `0004` provider-binding constraint rollout. This local import proof
explicitly retains the historical schema through `0003` for its ambiguous-account
fixtures; current-schema migration/adapter regressions run separately.

Primary references checked against the installed version:
[database/migrations](https://better-auth.com/docs/concepts/database),
[passwords](https://better-auth.com/docs/authentication/email-password),
[accounts and password setup](https://better-auth.com/docs/concepts/users-accounts),
[passkeys](https://better-auth.com/docs/plugins/passkey),
[OAuth provider](https://better-auth.com/docs/plugins/oauth-provider),
[resource verification](https://better-auth.com/docs/plugins/oauth-provider/resource-server),
and [tokens/revocation](https://better-auth.com/docs/plugins/oauth-provider/tokens).
