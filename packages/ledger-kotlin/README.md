# Kotlin ledger core

A pure Kotlin/JVM library for partial N0, following the shared
[ledger specification](../../docs/ledger-spec.md). It implements INR minor-unit
allocation, checked totals, canonical UTC millisecond instants and Kolkata report
days. This is not an Android app, API client, authentication integration, offline
store or measured device-performance result. It uses no Android SDK.
Production code uses Kotlin's standard library and Java time/math APIs; JSON parsing
and JUnit dependencies are confined to tests.

## Build and test

Use JDK 17 or 21. Kotlin **2.2.21** and Gradle **8.14.3** are pinned; both Kotlin and
Java compilation target JVM **17**, without downloading a separate toolchain. From
this directory:

```bash
./gradlew test
./gradlew build
```

The standard wrapper checks its Gradle distribution against the pinned official
SHA-256. Gradle dependencies are locked and artifact checksums are recorded in
`gradle/verification-metadata.xml`. Gradle caches normally live outside the checkout;
an isolated workspace may select a writable cache explicitly:

```bash
GRADLE_USER_HOME=/tmp/split-gradle-cache ./gradlew test
```

The tests read **the original** [`fixtures/ledger-v1.json`](../../fixtures/ledger-v1.json):
20 split and five instant cases. Expected outputs are read as literal JSON values;
no copied corpus, expected-value generator, or TypeScript execution is involved.
The fixture is a Gradle test input, so editing it invalidates an up-to-date test run.
An explicit fixture location can be supplied when running outside this checkout:

```bash
LEDGER_FIXTURES_PATH=/absolute/path/to/ledger-v1.json ./gradlew test
```

Additional seeded tests cover conservation and per-ID permutation invariance,
exact-share preservation, 100/101 participants, maximum products, strict input
shapes, UTF-16 identity differences, invalid text and total overflow. Date tests
cover invalid/leap dates, UTC-year bounds after offsets, precision, leap seconds,
and report-day independence from the host timezone. Results are in
`build/reports/tests/test/index.html` and `build/test-results/test/`.

## API

All public types live in `org.evolutionx.split.ledger`:

```kotlin
val result = calculateSplits(
    SplitInput(
        amountMinor = "1001",
        splitType = SplitType.PERCENTAGE,
        splits = listOf(Participant("alice", basisPoints = 5000), Participant("bob", basisPoints = 5000)),
    )
)
when (result) {
    is SplitResult.Success -> result.shares // Ordered Share(userId, amountMinor: Long).
    is SplitResult.Failure -> result.field // Optional signed remaining, with explicit unit.
}
```

- `calculateSplits` accepts canonical unsigned minor-unit text. A positive total is
  at most `9_999_999_999`; exact shares may be zero. Participants number 1–100 and
  have distinct nonempty IDs. Percentage weights are integer basis points totaling
  exactly 10,000. Missing/irrelevant split values are rejected, including missing
  exact zero; currency is INR only. Unsupported currency returns the `amount` field.
- Allocation uses checked `Long` arithmetic and largest remainders. Equal-remainder
  ties use JVM `String.compareTo`, matching JavaScript's unsigned UTF-16 code-unit
  order. Equality does not normalize, trim or case-fold IDs. Output always retains
  input order and zero shares. `FailureField.wireValue` and `RemainingUnit.wireValue`
  match the fixture representation.
- `MinorMoney.parseMinor` returns a bounded individual share or `null`, rejecting
  signs, whitespace, leading zeroes, Unicode digits, fractions and exponents.
  `parseLedgerTotal` separately parses signed SQL decimal text without floating
  point. `add`, `subtract`, `sum` and `formatMinor` enforce the backend safe-integer
  range `±9_007_199_254_740_991`, including every intermediate subtotal. Malformed
  decimal totals throw `IllegalArgumentException`; unsafe arithmetic throws
  `ArithmeticException`. No unsafe `Long` is rounded into a wire amount.
- `LedgerInstants.normalizeExplicit` returns an `Instant?` for strict Gregorian
  text with seconds, an explicit `Z`/`±HH:mm` offset and zero to three fractional
  digits. It accepts offsets through `±23:59`, validates the resulting **UTC** year
  1000–9999, and rejects sub-millisecond text without rounding. This is client/legacy
  normalization, not the canonical request boundary.
- `parseCanonical` returns an `Instant?` only for valid
  `YYYY-MM-DDTHH:mm:ss.SSSZ`. `canonicalUtc` serializes exactly that precision and
  rejects out-of-domain instants; `reportDay` uses `Asia/Kolkata`, independently of
  the host zone. These helpers do not interpret a device-local picker time or
  resolve DST folds/gaps. A final UTC instant in year 9999 may report in local year
  10000, matching the backend's date-label behavior.

Success amounts are `Long` values inside the library. Future transport adapters
must serialize minor units as base-10 **strings** and use canonical millisecond
instants, preserving an existing queued command's values and request ID. This
library does not authenticate IDs, check membership, write ledgers, or replace
authoritative server validation/transactions/receipt handling.

## Dependency updates

Review explicit version changes, then regenerate locks/checksums and inspect the
diffs before accepting them:

```bash
./gradlew test --write-locks --write-verification-metadata sha256
./gradlew clean test --dependency-verification strict
```

Generated checksums pin the artifacts obtained during the reviewed resolution;
they do not by themselves establish publisher authenticity. Do not update them just
to suppress an unexplained verification failure. Repeat strict verification with
an empty `GRADLE_USER_HOME` before submitting dependency updates: a warm cache may
hide missing checksums for parent POMs or other resolution metadata.
Fixture/specification changes
require the shared cross-client compatibility review described in the ledger spec.
