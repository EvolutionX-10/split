# SplitLedger (Swift)

A dependency-free Swift package for INR split previews and portable ledger instants.
It uses the existing [ledger specification](../../docs/ledger-spec.md) and reads the
same [JSON corpus](../../fixtures/ledger-v1.json) in tests. This is a pure core for a
future SwiftUI client; it does not add an iOS app, API client, authentication,
persistence, synchronization, or device performance evidence. The server remains
authoritative for financial writes and access control.

Requires Swift 6.0 or newer. From this directory:

```sh
swift test
swift build -c release
```

Tests resolve `fixtures/ledger-v1.json` from the repository using their source path.
Set `LEDGER_FIXTURES_PATH=/absolute/path/to/ledger-v1.json` when testing a relocated
package. The corpus is not copied into this package or bundled into its library.

```swift
import SplitLedger

let result = Ledger.allocate(
    amountMinor: "5",
    splitType: .equal,
    splits: [SplitParticipant(userId: "b"), SplitParticipant(userId: "a")]
)
// .success: b receives "2", a receives "3", preserving input order.
```

`currency` defaults to `INR`; other currencies fail the `amount` field. Amount and
exact-share strings must be canonical unsigned ASCII integers. Allocation requires
a positive total at most `9_999_999_999`, 1–100 distinct nonempty account IDs, and
explicit exact/percentage fields. Irrelevant fields and legacy missing-zero
defaults are rejected. Domain rejections expose a field and optional signed
remaining value/unit, without coupling presentation to English messages.

Products, sums and allocation use checked `Int64` arithmetic. `parseMinor` parses
canonical nonnegative integer text through the individual amount/share bound
`9_999_999_999`; allocation additionally requires a positive total.
`checkedAdd` also rejects inputs/results outside the backend JavaScript safe-integer
range, including cancellation involving unsafe inputs. Currency is never converted
through `Double`. Share equality, duplicate detection and remainder tie order use
exact UTF-16 code units: Swift's canonical Unicode `String` equality must not merge
distinct account IDs.

`LedgerInstant.parseCanonical` accepts exactly `YYYY-MM-DDTHH:mm:ss.SSSZ` within
UTC years 1000–9999. `normalizeExplicit` is a separate pre-transport helper accepting
explicit `Z`/`±HH:mm` and zero to three fractional digits; it rejects extra precision,
calendar rollover and leap seconds. Stored epoch milliseconds and Gregorian
conversion are integer-based. `reportDay` uses platform `Asia/Kolkata` timezone data,
including historical offsets; Foundation `Date` is used only for an exactly
representable whole-second timezone lookup. This is not a device-local wall-time
or DST picker implementation.

The fixture decoder is a test adapter, not a production JSON request validator.
Unknown fields, invalid JSON types, account authorization and idempotent server
transport still belong to future adapters. No Apple/Xcode build or physical-device
result is implied by a Linux Swift package build.
