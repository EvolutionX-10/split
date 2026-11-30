# Native calculation libraries

These are the first native code modules in the repository. The website remains
Next.js at the root. The modules implement local previews and instant normalization
for future SwiftUI/Compose clients; they are not mobile applications or a native API.

| Module                                   | Toolchain                                   | Public role                                                                                    |
| ---------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [ledger-swift](ledger-swift/README.md)   | Swift Package Manager, Swift 6+             | Checked INR allocation, exact identity rules, UTC millisecond instants and Kolkata report days |
| [ledger-kotlin](ledger-kotlin/README.md) | Kotlin 2.2.21, Gradle 8.14.3, JVM 17 target | The same financial/date rules as a pure Kotlin library; no Android SDK required                |

Both suites read the original [`fixtures/ledger-v1.json`](../fixtures/ledger-v1.json):
20 split vectors and five date vectors also consumed by TypeScript. Expected results
are literal shared constants. There is no JavaScript bridge, embedded TypeScript
runtime, copied fixture corpus or second authoritative ledger.

From the repository root, on a machine with the appropriate toolchain:

```bash
swift test --package-path packages/ledger-swift
swift build --package-path packages/ledger-swift --configuration release
packages/ledger-kotlin/gradlew --project-dir packages/ledger-kotlin \
  --dependency-verification strict test jar
```

For Linux/amd64 hosts with Docker but no Swift, CI's helper is also available:

```bash
bash scripts/test-ledger-swift.sh
```

It uses a digest-pinned official Swift 6.2.1 image, copies only package sources/tests
and the original fixture, runs as the invoking user, and disables container networking
during tests/build. Tool caches stay in temporary container paths and the helper cleans
up its temporary stage/container. Docker may pull the image first. Gradle's wrapper
distribution, dependencies and checksums are pinned; caches can be relocated using
`GRADLE_USER_HOME` without changing global environment settings.

The [ledger specification](../docs/ledger-spec.md) defines the policy, and the
[native plan](../docs/native-apps-plan.md) retains the rest of the delivery gates.
The [validation report](../docs/audit/2026-12-01/native-ledger-report.json) distinguishes
the actual Linux/JVM builds from work still requiring native platform tools/devices.

## Integration boundaries

- Add the local `SplitLedger` product to the future iOS project. Its package platform
  floor is not a decision about the app's deployment target or persistence framework.
- Add the Kotlin library to the future Android Gradle build with an explicit dependency
  boundary. It targets JVM 17 and uses `java.time`; API compatibility/desugaring and AGP
  integration still need Android build/device evidence. This run produces a JVM JAR.
- Preserve UTF-16 account identity and deterministic remainders. Swift's default string
  equality treats some distinct IDs as equivalent; the Swift core uses exact code units.
- Core inputs are typed domain values, not complete network DTO validation. Future
  adapters must enforce version/currency/field/ID bounds and serialize minor units as
  decimal strings. Kotlin's internal `Long` shares must not become JSON number amounts.
- Canonical request timestamps use exactly three UTC fractional digits. Offset-text
  normalization is a separate helper, limited to zero–three fractional digits; it does
  not reinterpret old queues or resolve a device-local DST fold/gap.
- The backend still owns authorization, validation, transactions and receipts. Keep
  the original version/request ID/representation on retries. Neither library writes
  financial records, authenticates an account, stores tokens or implements an outbox.

Release builds here do not establish launch time, frame rate, scrolling, memory,
device math latency, iOS SDK support or Android runtime behavior. SwiftUI/Compose
screens, native storage, authentication, signing and store distribution remain open.
