/// Portable INR allocation rules. Authentication, membership and persistence are server concerns.
public enum Ledger {
    public static let maximumAmountMinor: Int64 = 9_999_999_999
    public static let maximumParticipants = 100
    public static let percentageTotalBasisPoints: Int64 = 10_000
    public static let maximumSafeInteger: Int64 = 9_007_199_254_740_991

    /// Canonical unsigned ASCII integer text within the individual amount/share bound.
    public static func parseMinor(_ text: String) -> Int64? {
        guard !text.isEmpty, text.utf8.count <= 19 else { return nil }
        let digits = Array(text.utf8)
        guard digits.count == 1 || digits.first != 48 else { return nil }
        var result: Int64 = 0
        for digit in digits {
            guard digit >= 48 && digit <= 57 else { return nil }
            let (product, multiplicationOverflow) = result.multipliedReportingOverflow(by: 10)
            let (sum, additionOverflow) = product.addingReportingOverflow(Int64(digit - 48))
            guard !multiplicationOverflow && !additionOverflow else { return nil }
            result = sum
        }
        return result <= maximumAmountMinor ? result : nil
    }

    /// Aggregate arithmetic also respects the authoritative JavaScript safe-integer range.
    public static func checkedAdd(_ lhs: Int64, _ rhs: Int64) throws -> Int64 {
        let (sum, overflow) = lhs.addingReportingOverflow(rhs)
        guard !overflow else { throw ArithmeticFailure.overflow }
        let bounds = -maximumSafeInteger...maximumSafeInteger
        guard bounds.contains(lhs), bounds.contains(rhs), bounds.contains(sum) else {
            throw ArithmeticFailure.unsafeInteger
        }
        return sum
    }

    public static func allocate(
        amountMinor: String,
        splitType: SplitType,
        splits: [SplitParticipant],
        currency: String = "INR"
    ) -> SplitResult {
        guard currency == "INR", let total = parseMinor(amountMinor),
              total > 0, total <= maximumAmountMinor else {
            return .failure(ValidationFailure(field: .amount))
        }
        guard !splits.isEmpty, splits.count <= maximumParticipants else {
            return .failure(ValidationFailure(field: .members))
        }
        // Swift String equality normalizes Unicode. Account identity must not.
        let ids = splits.map { Array($0.userId.utf16) }
        guard ids.allSatisfy({ !$0.isEmpty }), Set(ids).count == splits.count else {
            return .failure(ValidationFailure(field: .members))
        }

        var shares: [Int64] = []
        if splitType == .exact {
            for participant in splits {
                guard participant.basisPoints == nil, let text = participant.amountMinor,
                      let minor = parseMinor(text), minor <= maximumAmountMinor else {
                    return .failure(ValidationFailure(field: .splits))
                }
                shares.append(minor)
            }
            guard let sum = try? shares.reduce(0, checkedAdd) else {
                return .failure(ValidationFailure(field: .splits))
            }
            let remaining = total - sum // Bounded by 100 individual expense bounds.
            if remaining != 0 {
                return .failure(ValidationFailure(
                    field: .splits, remaining: Remaining(value: String(remaining), unit: .minor)
                ))
            }
        } else {
            var weights: [Int64] = []
            for participant in splits {
                guard participant.amountMinor == nil else {
                    return .failure(ValidationFailure(field: .splits))
                }
                if splitType == .equal {
                    guard participant.basisPoints == nil else {
                        return .failure(ValidationFailure(field: .splits))
                    }
                    weights.append(1)
                } else {
                    guard let weight = participant.basisPoints,
                          (0...percentageTotalBasisPoints).contains(weight) else {
                        return .failure(ValidationFailure(field: .splits))
                    }
                    weights.append(weight)
                }
            }
            guard let denominator = try? weights.reduce(0, checkedAdd) else {
                return .failure(ValidationFailure(field: .splits))
            }
            if splitType == .percentage && denominator != percentageTotalBasisPoints {
                return .failure(ValidationFailure(
                    field: .splits,
                    remaining: Remaining(value: String(percentageTotalBasisPoints - denominator), unit: .basisPoints)
                ))
            }
            var remainders: [Int64] = []
            for weight in weights {
                let (product, overflow) = total.multipliedReportingOverflow(by: weight)
                guard !overflow else { return .failure(ValidationFailure(field: .splits)) }
                shares.append(product / denominator)
                remainders.append(product % denominator)
            }
            guard let sum = try? shares.reduce(0, checkedAdd) else {
                return .failure(ValidationFailure(field: .splits))
            }
            let remaining = total - sum
            let order = splits.indices.sorted { lhs, rhs in
                if remainders[lhs] != remainders[rhs] { return remainders[lhs] > remainders[rhs] }
                return ids[lhs].lexicographicallyPrecedes(ids[rhs])
            }
            // Largest-remainder allocation guarantees 0 <= remaining < participant count.
            guard remaining >= 0, remaining < Int64(splits.count) else {
                return .failure(ValidationFailure(field: .splits))
            }
            for index in 0..<Int(remaining) { shares[order[index]] += 1 }
        }
        return .success(zip(splits, shares).map { Share(userId: $0.0.userId, minor: $0.1) })
    }
}

public enum ArithmeticFailure: Error, Equatable, Sendable { case overflow, unsafeInteger }
public enum SplitType: String, Codable, Sendable { case equal, percentage, exact }
public enum ValidationField: String, Codable, Sendable { case amount, members, splits }
public enum RemainingUnit: String, Codable, Sendable { case minor, basisPoints }

public struct SplitParticipant: Sendable {
    public let userId: String
    public let amountMinor: String?
    public let basisPoints: Int64?

    public init(userId: String, amountMinor: String? = nil, basisPoints: Int64? = nil) {
        self.userId = userId
        self.amountMinor = amountMinor
        self.basisPoints = basisPoints
    }
}

public struct Share: Equatable, Sendable {
    public let userId: String
    public let minor: Int64
    public var amountMinor: String { String(minor) }

    public init(userId: String, minor: Int64) {
        self.userId = userId
        self.minor = minor
    }

    public static func == (lhs: Share, rhs: Share) -> Bool {
        lhs.userId.utf16.elementsEqual(rhs.userId.utf16) && lhs.minor == rhs.minor
    }
}

public struct Remaining: Equatable, Sendable {
    public let value: String
    public let unit: RemainingUnit
    public init(value: String, unit: RemainingUnit) { self.value = value; self.unit = unit }
}

public struct ValidationFailure: Equatable, Sendable {
    public let field: ValidationField
    public let remaining: Remaining?
    public init(field: ValidationField, remaining: Remaining? = nil) {
        self.field = field
        self.remaining = remaining
    }
}

public enum SplitResult: Equatable, Sendable {
    case success([Share])
    case failure(ValidationFailure)
}
