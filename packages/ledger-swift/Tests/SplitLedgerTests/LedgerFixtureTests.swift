import Foundation
import XCTest
@testable import SplitLedger

final class LedgerFixtureTests: XCTestCase {
    // Decode the language-neutral corpus separately from the typed library API.
    // Optional fields also permit deliberately invalid domain cases to reach allocation.
    private struct Corpus: Decodable {
        let specVersion: String
        let currency: String
        let reportTimeZone: String
        let limits: Limits
        let splitCases: [SplitCase]
        let instantCases: [InstantCase]
    }
    private struct Limits: Decodable {
        let maximumAmountMinor: String
        let maximumParticipants: Int
        let percentageTotalBasisPoints: Int64
    }
    private struct Participant: Decodable {
        let userId: String
        let amountMinor: String?
        let basisPoints: Int64?
    }
    private struct SplitCase: Decodable {
        let id: String
        let input: Input
        let expected: Expected
        struct Input: Decodable {
            let currency: String
            let amountMinor: String
            let splitType: SplitType
            let splits: [Participant]
        }
        struct Expected: Decodable {
            let ok: Bool
            let shares: [Participant]?
            let field: ValidationField?
            let remaining: ExpectedRemaining?
        }
        struct ExpectedRemaining: Decodable {
            let value: String
            let unit: RemainingUnit
        }
    }
    private struct InstantCase: Decodable {
        let id: String
        let input: Input
        let expected: Expected
        struct Input: Decodable { let instant: String }
        struct Expected: Decodable {
            let ok: Bool
            let canonicalUtc: String?
            let reportDay: String?
        }
    }

    private func corpus() throws -> Corpus {
        let path: URL
        if let configured = ProcessInfo.processInfo.environment["LEDGER_FIXTURES_PATH"] {
            path = URL(fileURLWithPath: configured)
        } else {
            var root = URL(fileURLWithPath: #filePath)
            for _ in 0..<5 { root.deleteLastPathComponent() }
            path = root.appendingPathComponent("fixtures/ledger-v1.json")
        }
        return try JSONDecoder().decode(Corpus.self, from: Data(contentsOf: path))
    }

    func testSharedCorpusMetadata() throws {
        let data = try corpus()
        XCTAssertEqual(data.specVersion, "1")
        XCTAssertEqual(data.currency, "INR")
        XCTAssertEqual(data.reportTimeZone, "Asia/Kolkata")
        XCTAssertEqual(data.limits.maximumAmountMinor, String(Ledger.maximumAmountMinor))
        XCTAssertEqual(data.limits.maximumParticipants, Ledger.maximumParticipants)
        XCTAssertEqual(data.limits.percentageTotalBasisPoints, Ledger.percentageTotalBasisPoints)
        XCTAssertEqual(data.splitCases.count, 20)
        XCTAssertEqual(data.instantCases.count, 5)
        let ids = data.splitCases.map(\.id) + data.instantCases.map(\.id)
        XCTAssertEqual(Set(ids).count, ids.count)
    }

    func testAllSharedSplitVectors() throws {
        for vector in try corpus().splitCases {
            let result = Ledger.allocate(
                amountMinor: vector.input.amountMinor,
                splitType: vector.input.splitType,
                splits: vector.input.splits.map {
                    SplitParticipant(userId: $0.userId, amountMinor: $0.amountMinor, basisPoints: $0.basisPoints)
                },
                currency: vector.input.currency
            )
            switch result {
            case .success(let actual):
                XCTAssertTrue(vector.expected.ok, vector.id)
                let expected = try XCTUnwrap(vector.expected.shares, vector.id)
                XCTAssertEqual(actual.count, expected.count, vector.id)
                for (share, expectation) in zip(actual, expected) {
                    // XCTest's String equality would normalize composed/decomposed IDs.
                    XCTAssertEqual(Array(share.userId.utf16), Array(expectation.userId.utf16), vector.id)
                    XCTAssertEqual(share.amountMinor, expectation.amountMinor, vector.id)
                }
            case .failure(let failure):
                XCTAssertFalse(vector.expected.ok, vector.id)
                XCTAssertEqual(failure.field, vector.expected.field, vector.id)
                XCTAssertEqual(failure.remaining?.value, vector.expected.remaining?.value, vector.id)
                XCTAssertEqual(failure.remaining?.unit, vector.expected.remaining?.unit, vector.id)
            }
        }
    }

    func testAllSharedInstantVectors() throws {
        for vector in try corpus().instantCases {
            let instant = LedgerInstant.normalizeExplicit(vector.input.instant)
            XCTAssertEqual(instant != nil, vector.expected.ok, vector.id)
            XCTAssertEqual(instant?.canonicalUTC, vector.expected.canonicalUtc, vector.id)
            XCTAssertEqual(instant?.reportDay, vector.expected.reportDay, vector.id)
        }
    }
}
