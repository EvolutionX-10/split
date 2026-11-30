import XCTest
@testable import SplitLedger

final class LedgerBoundaryTests: XCTestCase {
    private func shares(_ result: SplitResult, file: StaticString = #filePath, line: UInt = #line) throws -> [Share] {
        guard case .success(let value) = result else {
            XCTFail("Expected successful allocation", file: file, line: line)
            throw TestFailure.expectedSuccess
        }
        return value
    }
    private enum TestFailure: Error { case expectedSuccess }

    func testCanonicalMinorTextAndInt64Overflow() {
        for invalid in ["", "00", "01", "-0", "-1", "+1", " 1", "1 ", "1\n", "1.0", "1e2", "١", "１",
                        "10000000000", "9223372036854775807", "9223372036854775808", "18446744073709551616",
                        String(repeating: "9", count: 1000)] {
            XCTAssertNil(Ledger.parseMinor(invalid), invalid)
            XCTAssertEqual(Ledger.allocate(amountMinor: invalid, splitType: .equal, splits: [.init(userId: "a")]),
                           .failure(.init(field: .amount)), invalid)
        }
        XCTAssertEqual(Ledger.parseMinor("0"), 0)
        XCTAssertEqual(Ledger.parseMinor("9999999999"), Ledger.maximumAmountMinor)
    }

    func testCheckedAggregateBoundsAndOverflow() throws {
        XCTAssertEqual(try Ledger.checkedAdd(Ledger.maximumSafeInteger - 1, 1), Ledger.maximumSafeInteger)
        XCTAssertEqual(try Ledger.checkedAdd(-Ledger.maximumSafeInteger + 1, -1), -Ledger.maximumSafeInteger)
        XCTAssertThrowsError(try Ledger.checkedAdd(Ledger.maximumSafeInteger, 1)) {
            XCTAssertEqual($0 as? ArithmeticFailure, .unsafeInteger)
        }
        XCTAssertThrowsError(try Ledger.checkedAdd(-Ledger.maximumSafeInteger, -1))
        XCTAssertThrowsError(try Ledger.checkedAdd(Int64.max, 1)) {
            XCTAssertEqual($0 as? ArithmeticFailure, .overflow)
        }
        XCTAssertThrowsError(try Ledger.checkedAdd(Int64.min, -1))
        XCTAssertThrowsError(try Ledger.checkedAdd(Int64.max, -Int64.max))
    }

    func testParticipantLimitAndConservation() throws {
        let participants = (0..<100).reversed().map { SplitParticipant(userId: "member-\($0)") }
        for count in 1...100 {
            for total in [Int64(1), 2, 99, 100, 101, Ledger.maximumAmountMinor] {
                let allocation = try shares(Ledger.allocate(
                    amountMinor: String(total), splitType: .equal, splits: Array(participants.prefix(count))
                ))
                XCTAssertEqual(try allocation.map(\.minor).reduce(0, Ledger.checkedAdd), total)
                XCTAssertEqual(allocation.count, count)
                XCTAssertTrue(allocation.allSatisfy { $0.minor >= 0 })
                XCTAssertLessThanOrEqual(allocation.map(\.minor).max()! - allocation.map(\.minor).min()!, 1)
            }
        }
        XCTAssertEqual(Ledger.allocate(amountMinor: "1", splitType: .equal,
                                       splits: participants + [.init(userId: "extra")]),
                       .failure(.init(field: .members)))
        XCTAssertEqual(Ledger.allocate(amountMinor: "1", splitType: .equal, splits: [.init(userId: "")]),
                       .failure(.init(field: .members)))
    }

    func testWeightedConservationAndPermutation() throws {
        let participants: [SplitParticipant] = [
            .init(userId: "z", basisPoints: 0), .init(userId: "b", basisPoints: 3333),
            .init(userId: "a", basisPoints: 3333), .init(userId: "c", basisPoints: 3334),
        ]
        for total in [Int64(1), 2, 5, 99, 100, 999, Ledger.maximumAmountMinor] {
            var reference: [[UInt16]: Int64]?
            for start in participants.indices {
                let permutation = Array(participants[start...]) + Array(participants[..<start])
                let allocation = try shares(Ledger.allocate(amountMinor: String(total), splitType: .percentage, splits: permutation))
                XCTAssertEqual(try allocation.map(\.minor).reduce(0, Ledger.checkedAdd), total)
                let byId = Dictionary(uniqueKeysWithValues: allocation.map { (Array($0.userId.utf16), $0.minor) })
                if let reference { XCTAssertEqual(byId, reference) } else { reference = byId }
                XCTAssertEqual(allocation.map { Array($0.userId.utf16) }, permutation.map { Array($0.userId.utf16) })
                XCTAssertEqual(byId[Array("z".utf16)], 0)
            }
        }
    }

    func testExactSharesAndSignedRemaining() throws {
        let allocation = try shares(Ledger.allocate(amountMinor: "1", splitType: .exact, splits: [
            .init(userId: "b", amountMinor: "0"), .init(userId: "a", amountMinor: "1"),
        ]))
        XCTAssertEqual(allocation.map(\.minor), [0, 1])
        XCTAssertEqual(Ledger.allocate(amountMinor: "1", splitType: .exact, splits: [
            .init(userId: "a", amountMinor: "9999999999"), .init(userId: "b", amountMinor: "9999999999"),
        ]), .failure(.init(field: .splits, remaining: .init(value: "-19999999997", unit: .minor))))
        XCTAssertEqual(Ledger.allocate(amountMinor: "1", splitType: .percentage, splits: [
            .init(userId: "a", basisPoints: 10000), .init(userId: "b", basisPoints: 1),
        ]), .failure(.init(field: .splits, remaining: .init(value: "-1", unit: .basisPoints))))
    }

    func testTypedInputsRejectMissingAndIrrelevantFields() {
        let cases: [(SplitType, SplitParticipant)] = [
            (.exact, .init(userId: "a")), (.percentage, .init(userId: "a")),
            (.equal, .init(userId: "a", amountMinor: "0")),
            (.equal, .init(userId: "a", basisPoints: 0)),
            (.exact, .init(userId: "a", amountMinor: "1", basisPoints: 0)),
            (.percentage, .init(userId: "a", amountMinor: "1", basisPoints: 10000)),
            (.exact, .init(userId: "a", amountMinor: "01")),
            (.exact, .init(userId: "a", amountMinor: "10000000000")),
            (.percentage, .init(userId: "a", basisPoints: -1)),
            (.percentage, .init(userId: "a", basisPoints: 10001)),
            (.percentage, .init(userId: "a", basisPoints: Int64.max)),
        ]
        for (type, participant) in cases {
            XCTAssertEqual(Ledger.allocate(amountMinor: "1", splitType: type, splits: [participant]),
                           .failure(.init(field: .splits)))
        }
        XCTAssertEqual(Ledger.allocate(amountMinor: "1", splitType: .equal, splits: [.init(userId: "a")], currency: "USD"),
                       .failure(.init(field: .amount)))
    }

    func testUTF16IdentityEqualityAndTieOrder() throws {
        // Default Swift equality considers these equivalent; account IDs must remain separate.
        XCTAssertEqual("é", "e\u{301}")
        XCTAssertNotEqual(Share(userId: "é", minor: 1), Share(userId: "e\u{301}", minor: 1))
        let ids = ["user-\u{E000}", "user-\u{10000}", "user-é", "user-e\u{301}", "user-e"]
        let allocation = try shares(Ledger.allocate(amountMinor: "3", splitType: .equal,
                                                   splits: ids.map { .init(userId: $0) }))
        XCTAssertEqual(allocation.map(\.minor), [0, 0, 1, 1, 1])
        let duplicate = Ledger.allocate(amountMinor: "1", splitType: .equal, splits: [.init(userId: "a"), .init(userId: "a")])
        XCTAssertEqual(duplicate, .failure(.init(field: .members)))
    }
}
