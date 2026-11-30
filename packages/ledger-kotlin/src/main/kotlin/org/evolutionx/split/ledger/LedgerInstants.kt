package org.evolutionx.split.ledger

import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeFormatterBuilder
import java.time.temporal.ChronoField
import java.util.Locale

/** Instant parsing is separate from device-local date picking and DST disambiguation. */
object LedgerInstants {
    const val REPORT_TIME_ZONE: String = "Asia/Kolkata"

    private val reportingZone = ZoneId.of(REPORT_TIME_ZONE)
    private val explicit = Regex(
        "([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})" +
            "(?:\\.([0-9]{1,3}))?(Z|[+-][0-9]{2}:[0-9]{2})",
    )
    private val canonical = Regex("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z")
    private val utcFormatter: DateTimeFormatter = DateTimeFormatterBuilder()
        .appendPattern("uuuu-MM-dd'T'HH:mm:ss")
        .appendFraction(ChronoField.NANO_OF_SECOND, 3, 3, true)
        .appendLiteral('Z')
        .toFormatter(Locale.ROOT)
        .withZone(ZoneOffset.UTC)

    /** Client/legacy normalization only: explicit offset, zero to three fractional digits. */
    fun normalizeExplicit(text: String): Instant? {
        val match = explicit.matchEntire(text) ?: return null
        val parts = match.groupValues
        return try {
            val local = LocalDateTime.of(
                parts[1].toInt(), parts[2].toInt(), parts[3].toInt(),
                parts[4].toInt(), parts[5].toInt(), parts[6].toInt(),
                parts[7].padEnd(3, '0').toInt() * 1_000_000,
            )
            val offset = parts[8]
            val seconds = if (offset == "Z") 0L else {
                val hours = offset.substring(1, 3).toInt()
                val minutes = offset.substring(4, 6).toInt()
                if (hours > 23 || minutes > 59) return null
                (hours * 3600L + minutes * 60L) * if (offset[0] == '-') -1L else 1L
            }
            // Explicit arithmetic supports the same ±HH:mm domain as web parsing,
            // without inheriting ZoneOffset's narrower ±18-hour construction limit.
            val instant = local.toInstant(ZoneOffset.UTC).minusSeconds(seconds)
            instant.takeIf { it.atOffset(ZoneOffset.UTC).year in 1000..9999 }
        } catch (_: DateTimeException) {
            null
        }
    }

    /** Strict v1 request boundary: no offsets, padding changes, or precision coercion. */
    fun parseCanonical(text: String): Instant? {
        if (!canonical.matches(text)) return null
        return normalizeExplicit(text)?.takeIf { canonicalUtc(it) == text }
    }

    fun canonicalUtc(instant: Instant): String {
        require(instant.nano % 1_000_000 == 0) { "Sub-millisecond precision is not a v1 instant" }
        require(instant.atOffset(ZoneOffset.UTC).year in 1000..9999) { "UTC year must be 1000–9999" }
        return utcFormatter.format(instant)
    }

    fun reportDay(instant: Instant): String {
        canonicalUtc(instant) // Apply the same year/precision domain before reporting.
        val day = instant.atZone(reportingZone).toLocalDate()
        // A final UTC day in year 9999 can report in local year 10000; no '+' prefix.
        return day.year.toString().padStart(4, '0') + "-" +
            day.monthValue.toString().padStart(2, '0') + "-" + day.dayOfMonth.toString().padStart(2, '0')
    }
}
