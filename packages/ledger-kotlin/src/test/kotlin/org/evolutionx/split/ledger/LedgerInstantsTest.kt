package org.evolutionx.split.ledger

import java.time.Instant
import java.util.TimeZone
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotNull
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test

class LedgerInstantsTest {
    @Test
    fun `canonical requests require exactly UTC milliseconds`() {
        val canonical = "2026-11-30T18:30:00.000Z"
        assertEquals(canonical, LedgerInstants.canonicalUtc(LedgerInstants.parseCanonical(canonical)!!))
        for (invalid in listOf(
            "2026-11-30T18:30:00Z", "2026-11-30T18:30:00.0Z", "2026-11-30T18:30:00.00Z",
            "2026-11-30T18:30:00.0000Z", "2026-11-30T18:30:00.000+00:00", "2026-11-30T18:30:00.000z",
        )) assertNull(LedgerInstants.parseCanonical(invalid), invalid)
        assertThrows(IllegalArgumentException::class.java) { LedgerInstants.canonicalUtc(Instant.parse("2026-01-01T00:00:00.000000001Z")) }
    }

    @Test
    fun `explicit normalization pads precision without truncation or implicit timezone`() {
        assertEquals("2026-11-30T18:30:00.000Z", LedgerInstants.canonicalUtc(LedgerInstants.normalizeExplicit("2026-12-01T00:00:00+05:30")!!))
        assertEquals("2026-11-30T18:30:00.100Z", LedgerInstants.canonicalUtc(LedgerInstants.normalizeExplicit("2026-12-01T00:00:00.1+05:30")!!))
        assertEquals("2026-11-30T18:30:00.120Z", LedgerInstants.canonicalUtc(LedgerInstants.normalizeExplicit("2026-12-01T00:00:00.12+05:30")!!))
        assertEquals("2026-11-30T00:01:00.000Z", LedgerInstants.canonicalUtc(LedgerInstants.normalizeExplicit("2026-12-01T00:00:00+23:59")!!))
        assertNull(LedgerInstants.normalizeExplicit("2026-12-01T00:00:00.1234Z"))
        assertNull(LedgerInstants.normalizeExplicit("2026-12-01T00:00:00.123"))
    }

    @Test
    fun `Gregorian dates and clock fields reject normalization and leap seconds`() {
        assertNotNull(LedgerInstants.normalizeExplicit("2000-02-29T00:00:00Z"))
        assertNotNull(LedgerInstants.normalizeExplicit("2028-02-29T00:00:00Z"))
        for (invalid in listOf(
            "1900-02-29T00:00:00Z", "2026-02-29T00:00:00Z", "2026-02-30T00:00:00Z",
            "2026-00-01T00:00:00Z", "2026-13-01T00:00:00Z", "2026-01-00T00:00:00Z",
            "2026-01-01T24:00:00Z", "2026-01-01T00:60:00Z", "2016-12-31T23:59:60Z",
            "2026-01-01T00:00:00+24:00", "2026-01-01T00:00:00+05:60",
            "2026-1-01T00:00:00Z", "2026-01-01t00:00:00Z", " 2026-01-01T00:00:00Z",
            "2026-01-01T00:00:00Z\n", "２０２６-01-01T00:00:00Z",
        )) assertNull(LedgerInstants.normalizeExplicit(invalid), invalid)
    }

    @Test
    fun `UTC year bounds apply after offset normalization`() {
        assertNotNull(LedgerInstants.parseCanonical("1000-01-01T00:00:00.000Z"))
        assertNotNull(LedgerInstants.parseCanonical("9999-12-31T23:59:59.999Z"))
        assertEquals("1000-01-01T00:30:00.000Z", LedgerInstants.canonicalUtc(LedgerInstants.normalizeExplicit("0999-12-31T23:30:00-01:00")!!))
        for (invalid in listOf(
            "0999-12-31T23:59:59.999Z", "0000-01-01T00:00:00.000Z",
            "1000-01-01T00:00:00.000+00:01", "9999-12-31T23:59:59.999-00:01",
            "10000-01-01T00:00:00.000Z", "+010000-01-01T00:00:00.000Z",
        )) assertNull(LedgerInstants.normalizeExplicit(invalid), invalid)
        assertThrows(IllegalArgumentException::class.java) { LedgerInstants.canonicalUtc(Instant.parse("0999-12-31T00:00:00Z")) }
        assertEquals("10000-01-01", LedgerInstants.reportDay(Instant.parse("9999-12-31T23:59:59.999Z")))
    }

    @Test
    fun `Kolkata day boundaries do not depend on the host timezone`() {
        val previous = TimeZone.getDefault()
        try {
            for (zone in listOf("UTC", "America/New_York", "Pacific/Auckland")) {
                TimeZone.setDefault(TimeZone.getTimeZone(zone))
                assertEquals("2026-11-30", LedgerInstants.reportDay(Instant.parse("2026-11-30T18:29:59.999Z")))
                assertEquals("2026-12-01", LedgerInstants.reportDay(Instant.parse("2026-11-30T18:30:00.000Z")))
                // Kolkata used +05:21:10 in 1900; a fixed +05:30 shortcut is wrong.
                assertEquals("1900-01-01", LedgerInstants.reportDay(Instant.parse("1900-01-01T18:38:49.999Z")))
                assertEquals("1900-01-02", LedgerInstants.reportDay(Instant.parse("1900-01-01T18:38:50.000Z")))
            }
        } finally {
            TimeZone.setDefault(previous)
        }
    }
}
