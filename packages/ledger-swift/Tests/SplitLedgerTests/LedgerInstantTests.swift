import XCTest
@testable import SplitLedger

final class LedgerInstantTests: XCTestCase {
    func testCanonicalPrecisionAndPreEpochMilliseconds() throws {
        let instant = try XCTUnwrap(LedgerInstant.parseCanonical("1969-12-31T23:59:59.999Z"))
        XCTAssertEqual(instant.epochMilliseconds, -1)
        XCTAssertEqual(instant.canonicalUTC, "1969-12-31T23:59:59.999Z")
        XCTAssertEqual(instant.reportDay, "1970-01-01")
        XCTAssertEqual(LedgerInstant.parseCanonical("1970-01-01T00:00:00.000Z")?.epochMilliseconds, 0)
        for text in ["2026-12-01T00:00:00Z", "2026-12-01T00:00:00.1Z", "2026-12-01T00:00:00.12Z",
                     "2026-12-01T00:00:00.1230Z", "2026-12-01T05:30:00.123+05:30"] {
            XCTAssertNil(LedgerInstant.parseCanonical(text), text)
        }
        XCTAssertEqual(LedgerInstant.normalizeExplicit("2026-12-01T00:00:00.1Z")?.canonicalUTC, "2026-12-01T00:00:00.100Z")
        XCTAssertEqual(LedgerInstant.normalizeExplicit("2026-12-01T00:00:00Z")?.canonicalUTC, "2026-12-01T00:00:00.000Z")
        XCTAssertEqual(LedgerInstant.normalizeExplicit("2026-12-01T23:59:00.123+23:59")?.canonicalUTC,
                       "2026-12-01T00:00:00.123Z")
        XCTAssertEqual(LedgerInstant.normalizeExplicit("2026-12-01T00:00:00.123-23:59")?.canonicalUTC,
                       "2026-12-01T23:59:00.123Z")
    }

    func testInvalidCalendarsLeapSecondsOffsetsAndPrecision() {
        for text in ["2026-02-29T00:00:00.000Z", "1900-02-29T00:00:00.000Z", "2026-04-31T00:00:00.000Z",
                     "2026-00-01T00:00:00.000Z", "2026-13-01T00:00:00.000Z", "2026-01-00T00:00:00.000Z",
                     "2026-12-01T24:00:00.000Z", "2026-12-01T00:60:00.000Z", "2026-12-01T00:00:60.000Z",
                     "2026-12-01T00:00:00.1234Z", "2026-12-01T00:00:00.Z", "2026-12-01T00:00:00.000+24:00",
                     "2026-12-01T00:00:00.000+00:60", "2026-12-01T00:00:00.000+0530", "2026-12-01T00:00:00.000",
                     "2026-12-01t00:00:00.000Z", "2026-12-01T00:00:00.000z", "2026-12-01T00:00:00.000Z\n",
                     "２０２６-12-01T00:00:00.000Z", "", "2026"] {
            XCTAssertNil(LedgerInstant.normalizeExplicit(text), text)
        }
        XCTAssertNotNil(LedgerInstant.parseCanonical("2000-02-29T00:00:00.000Z"))
        XCTAssertNotNil(LedgerInstant.parseCanonical("2024-02-29T00:00:00.000Z"))
    }

    func testUTCYearBoundsAfterOffsetNormalization() {
        XCTAssertNotNil(LedgerInstant.parseCanonical("1000-01-01T00:00:00.000Z"))
        XCTAssertNotNil(LedgerInstant.parseCanonical("9999-12-31T23:59:59.999Z"))
        XCTAssertEqual(LedgerInstant.parseCanonical("9999-12-31T23:59:59.999Z")?.reportDay, "10000-01-01")
        XCTAssertNil(LedgerInstant.normalizeExplicit("0999-12-31T23:59:59.999Z"))
        XCTAssertNil(LedgerInstant.normalizeExplicit("1000-01-01T00:00:00.000+00:01"))
        XCTAssertNil(LedgerInstant.normalizeExplicit("9999-12-31T23:59:59.999-00:01"))
        XCTAssertNil(LedgerInstant.normalizeExplicit("10000-01-01T00:00:00.000Z"))
        XCTAssertEqual(LedgerInstant.normalizeExplicit("0999-12-31T23:59:00.000-00:01")?.canonicalUTC,
                       "1000-01-01T00:00:00.000Z")
    }

    func testReportDayRolloverIsIndependentOfOffsetAndMillisecond() {
        XCTAssertEqual(LedgerInstant.parseCanonical("2024-02-29T18:29:59.999Z")?.reportDay, "2024-02-29")
        XCTAssertEqual(LedgerInstant.parseCanonical("2024-02-29T18:30:00.000Z")?.reportDay, "2024-03-01")
        XCTAssertEqual(LedgerInstant.parseCanonical("2026-12-31T18:30:00.000Z")?.reportDay, "2027-01-01")
    }

    func testHistoricalKolkataOffsetIsNotHardCodedToFiveAndHalfHours() {
        // In 1900 Kolkata used +05:21:10, rather than the modern +05:30 offset.
        XCTAssertEqual(LedgerInstant.parseCanonical("1900-01-01T18:38:49.999Z")?.reportDay, "1900-01-01")
        XCTAssertEqual(LedgerInstant.parseCanonical("1900-01-01T18:38:50.000Z")?.reportDay, "1900-01-02")
    }
}
