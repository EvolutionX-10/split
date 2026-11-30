# Shared ledger service and command foundation

Implemented as a **partial N0** step on 30 November 2026. The existing website now
uses principal-based expense/payment services. This does not publish an HTTP API,
issue native tokens, choose an authentication authority, or create native projects.
The [native plan](native-apps-plan.md) and [A0 evidence](authentication-spike.md)
retain the remaining acceptance gates.

## Boundaries that exist today

```mermaid
flowchart LR
    UI[Existing web and offline replay] --> Action[Server Action]
    Action --> Session[Auth.js session adapter]
    Session --> Principal[Internal user ID]
    Action --> Service[Ledger service]
    Principal --> Service
    Service --> PG[(Ledger and receipts transaction)]
    Service --> Action
    Action --> Cache[Web cache invalidation]
    Draft[Draft v1 command executor] --> Service
```

`src/lib/server/web-principal.ts` resolves the normal authenticated web session to
`Principal = { userId: string }`. The expense and settlement actions pass that
principal and an explicit database dependency into `ledger-service.ts`. Services
validate commands again, check owner/participant/membership policy, and atomically
commit ledger rows and receipts. Authentication and cache APIs remain in the web
adapter. The existing public action inputs, return shapes and queue protocol stay
compatible.

**A principal's shape is not proof of identity.** `requirePrincipal` checks structure
and rejects an absent/malformed principal; it does not authenticate it. Only trusted
server adapters may construct one after checking credentials and resolving the
existing internal account ID. These modules are `server-only`, not Server Actions.
Never export a public wrapper accepting a principal/user ID from a body, header or
unverified token. A later bearer adapter must implement A0's issuer, audience,
scope, token-kind, expiry, revocation and account-mapping policy first.

`executeLedgerCommandV1` is an internal proof dispatcher. It validates a draft
command and invokes the same services, returning a committed acknowledgement and
`affectedGroupId` only after the transaction resolves. It deliberately does not call
Next.js cache APIs. A future HTTP adapter must apply Route Handler-compatible cache
invalidation after commit; copying an action-only cache API into a route is insufficient.
This executor is not reachable through a new route and cannot sign a native client in.

## Draft version-1 command

The runtime adapter is `src/lib/contracts/ledger-v1.ts`. Its generated
[JSON Schema](../contracts/ledger-command-v1.schema.json) describes wire **shape**;
the adapter additionally validates calendar instants, unique participants and split
totals through the existing domain schemas. Identity and live membership are checked
by the services. JSON Schema validation alone does not authorize or validate a write.

```json
{
	"version": 1,
	"kind": "add_expense",
	"ownerId": "existing-internal-user-id",
	"mutationId": "90000000-0000-4000-8000-000000000001",
	"groupId": "10000000-0000-4000-8000-000000000001",
	"currency": "INR",
	"amountMinor": "1001",
	"description": "Dinner",
	"category": "food",
	"paidBy": "existing-internal-user-id",
	"expenseDate": "2026-11-30T18:29:59.123Z",
	"splitType": "equal",
	"splits": [{ "userId": "existing-internal-user-id" }]
}
```

- Money is a canonical decimal minor-unit string: positive totals `"1"` through
  `"9999999999"`, with `"0"` permitted for individual exact shares. Numeric JSON
  amounts, signs, leading zeroes, exponents and other currencies are rejected.
- Equal splits contain only IDs; percentage splits require integer `basisPoints`
  totaling 10,000; exact splits require explicit `amountMinor` values totaling the
  expense. Unknown/irrelevant fields and unknown versions/kinds are rejected.
- Instants must round-trip as `YYYY-MM-DDTHH:mm:ss.SSSZ`, within years 1000–9999.
  Normalize native date-picker inputs before creating an intent, then persist that
  instant unchanged. This is a command precision policy, not permission to truncate
  existing history timestamps or PostgreSQL pagination cursors.
- `settle_up` uses the same version/owner/request/group/currency/amount fields, plus
  `fromUserId`, `toUserId`, and optional `note`. Absent and empty notes remain distinct.
  Only a participant may record the payment; overpayments remain supported.

The [portable ledger specification](ledger-spec.md) and its shared JSON corpus pin
financial allocation and date behavior for future Swift/Kotlin consumers. They do
not establish native build or performance support. A later OpenAPI document must
add actual HTTP paths, credential schemes, bounded read DTOs, status codes, stable
error envelopes and generated-client evidence before N2 is complete.

Run `bun run check:contracts` to check generated-schema drift. When intentionally
changing the draft, run `bun scripts/ledger-contract.ts --write`, format the result,
and review it with the runtime and consumer tests. This command runs in CI.

## Existing receipts and upgrades

The legacy validation schemas and `idempotency.ts` are unchanged. They still hash
the parsed legacy command, including its decimal text, ordered participant array,
present optional fields and ISO-normalized Date. Do not “clean up” old decimal text,
drop unused legacy split fields, sort participants, add defaults, or change precision
while replaying an existing intent.

[`fixtures/receipts-v0.json`](../fixtures/receipts-v0.json) freezes two synthetic
pre-extraction normalization examples. Their canonical JSON and SHA-256 constants
were independently checked against the original actions at `ff5ec12` in disposable
Postgres. Current tests seed those receipts and ledger rows directly, then prove
the extracted services and normal replay return the original IDs. Normalizing an
old `"010.0"` to `"10.00"` under its existing request ID still raises a conflict.

New v1 commands convert canonical minor strings to the existing two-decimal domain
representation. When that representation is identical, web/v1 concurrent retries
share one receipt. This is not a promise that any legacy intent can be re-encoded
as v1 under the same ID: old clients must retry their original command format.
Future outboxes must persist command version and immutable intent together.
Neither transport nor account migration may mint a replacement ID to avoid a
conflict. IDs remain scoped to the existing owner and replays recheck membership.

## Validation and next step

The [foundation audit](audit/2026-11-30/native-foundation-report.json) records 245
passing tests, the two original-action receipt checks, production build, TypeScript,
schema drift checks and signed-in production-browser expense/payment/offline smoke
flows. No database migration, financial repair, provider configuration or production
data access is part of this change.

The subsequent [isolated authority proof](authentication-proof-results.md) exercises
the first local password/passkey/OAuth candidate checks. Next, validate the remaining
owned-staging, real-provider, migration/recovery and native-flow gates before A0 closes.
Keep the mechanical monorepo move and public native API in their own reviewable changes
after those boundaries stabilize.
