import Foundation

/// Millisecond precision is preserved as an integer; this is not a device-local date parser.
public struct LedgerInstant: Equatable, Sendable {
    public let epochMilliseconds: Int64

    private init(epochMilliseconds: Int64) { self.epochMilliseconds = epochMilliseconds }

    /// Strict version-1 request representation: YYYY-MM-DDTHH:mm:ss.SSSZ.
    public static func parseCanonical(_ text: String) -> LedgerInstant? {
        guard text.utf8.count == 24, text.utf8.last == 90,
              let instant = normalizeExplicit(text), instant.canonicalUTC == text else { return nil }
        return instant
    }

    /// Pre-transport normalization only: explicit Z or ±HH:mm, and 0–3 fractional digits.
    /// Rejects extra precision, invalid calendar dates, leap seconds and UTC years outside 1000–9999.
    public static func normalizeExplicit(_ text: String) -> LedgerInstant? {
        guard (20...29).contains(text.utf8.count) else { return nil }
        let bytes = Array(text.utf8)
        func number(_ start: Int, _ count: Int) -> Int64? {
            guard start + count <= bytes.count else { return nil }
            var value: Int64 = 0
            for byte in bytes[start..<(start + count)] {
                guard byte >= 48 && byte <= 57 else { return nil }
                value = value * 10 + Int64(byte - 48)
            }
            return value
        }
        guard bytes[4] == 45, bytes[7] == 45, bytes[10] == 84,
              bytes[13] == 58, bytes[16] == 58,
              let year = number(0, 4), let month = number(5, 2), let day = number(8, 2),
              let hour = number(11, 2), let minute = number(14, 2), let second = number(17, 2),
              (1...9999).contains(year), (1...12).contains(month),
              (1...daysInMonth(year, month)).contains(day),
              hour <= 23, minute <= 59, second <= 59 else { return nil }
        var index = 19
        var millisecond: Int64 = 0
        if bytes[index] == 46 {
            index += 1
            let start = index
            while index < bytes.count && bytes[index] >= 48 && bytes[index] <= 57 { index += 1 }
            let count = index - start
            guard (1...3).contains(count), let fraction = number(start, count) else { return nil }
            millisecond = fraction * (count == 1 ? 100 : count == 2 ? 10 : 1)
        }
        guard index < bytes.count else { return nil }
        var offsetSeconds: Int64 = 0
        if bytes[index] == 90 {
            guard index + 1 == bytes.count else { return nil }
        } else {
            guard index + 6 == bytes.count, bytes[index] == 43 || bytes[index] == 45,
                  bytes[index + 3] == 58, let offsetHour = number(index + 1, 2),
                  let offsetMinute = number(index + 4, 2), offsetHour <= 23, offsetMinute <= 59 else { return nil }
            offsetSeconds = (offsetHour * 60 + offsetMinute) * 60 * (bytes[index] == 45 ? -1 : 1)
        }
        // Four-digit calendar components bound every intermediate far below Int64.max.
        let seconds = daysFromCivil(year, month, day) * 86_400 + hour * 3600 + minute * 60 + second - offsetSeconds
        let normalizedYear = civilFromDays(floorDiv(seconds, 86_400)).year
        guard (1000...9999).contains(normalizedYear) else { return nil }
        return LedgerInstant(epochMilliseconds: seconds * 1000 + millisecond)
    }

    public var canonicalUTC: String {
        let seconds = Self.floorDiv(epochMilliseconds, 1000)
        let day = Self.floorDiv(seconds, 86_400)
        let time = seconds - day * 86_400
        let date = Self.civilFromDays(day)
        let milliseconds = epochMilliseconds - seconds * 1000
        return "\(Self.pad(date.year, 4))-\(Self.pad(date.month))-\(Self.pad(date.day))T\(Self.pad(time / 3600)):\(Self.pad(time / 60 % 60)):\(Self.pad(time % 60)).\(Self.pad(milliseconds, 3))Z"
    }

    /// Asia/Kolkata uses platform timezone data, including historical offset changes.
    /// Floating-point Date is used only for an exactly representable whole-second timezone lookup.
    public var reportDay: String {
        let seconds = Self.floorDiv(epochMilliseconds, 1000)
        let zone = TimeZone(identifier: "Asia/Kolkata")!
        let offset = Int64(zone.secondsFromGMT(for: Date(timeIntervalSince1970: Double(seconds))))
        let date = Self.civilFromDays(Self.floorDiv(seconds + offset, 86_400))
        return "\(Self.pad(date.year, 4))-\(Self.pad(date.month))-\(Self.pad(date.day))"
    }

    private static func pad(_ value: Int64, _ count: Int = 2) -> String {
        let text = String(value)
        return String(repeating: "0", count: max(0, count - text.count)) + text
    }

    private static func daysInMonth(_ year: Int64, _ month: Int64) -> Int64 {
        if month == 2 { return year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) ? 29 : 28 }
        return [4, 6, 9, 11].contains(month) ? 30 : 31
    }

    private static func floorDiv(_ value: Int64, _ divisor: Int64) -> Int64 {
        let quotient = value / divisor
        return value % divisor < 0 ? quotient - 1 : quotient
    }

    // Proleptic Gregorian civil-date arithmetic, with Unix epoch day zero.
    private static func daysFromCivil(_ year: Int64, _ month: Int64, _ day: Int64) -> Int64 {
        let adjustedYear = year - (month <= 2 ? 1 : 0)
        let era = floorDiv(adjustedYear, 400)
        let yearOfEra = adjustedYear - era * 400
        let dayOfYear = (153 * (month + (month > 2 ? -3 : 9)) + 2) / 5 + day - 1
        return era * 146_097 + yearOfEra * 365 + yearOfEra / 4 - yearOfEra / 100 + dayOfYear - 719_468
    }

    private static func civilFromDays(_ days: Int64) -> (year: Int64, month: Int64, day: Int64) {
        let shifted = days + 719_468
        let era = floorDiv(shifted, 146_097)
        let dayOfEra = shifted - era * 146_097
        let yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36_524 - dayOfEra / 146_096) / 365
        let dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100)
        let monthPrime = (5 * dayOfYear + 2) / 153
        let month = monthPrime + (monthPrime < 10 ? 3 : -9)
        return (yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, dayOfYear - (153 * monthPrime + 2) / 5 + 1)
    }
}
