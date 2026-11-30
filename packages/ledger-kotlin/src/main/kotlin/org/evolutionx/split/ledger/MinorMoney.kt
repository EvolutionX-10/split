package org.evolutionx.split.ledger

/** Integer minor units only. No locale parsing or binary floating-point conversion. */
object MinorMoney {
    const val MAX_AMOUNT_MINOR: Long = 9_999_999_999L
    const val MAX_SAFE_TOTAL_MINOR: Long = 9_007_199_254_740_991L

    private val canonicalMinor = Regex("(?:0|[1-9][0-9]*)")
    private val ledgerDecimal = Regex("-?[0-9]+(?:\\.[0-9]{1,2})?")

    /** A bounded individual share; the caller decides whether zero is permitted. */
    fun parseMinor(text: String): Long? {
        if (text.length > 10 || !canonicalMinor.matches(text)) return null
        val value = text.toLongOrNull() ?: return null
        return value.takeIf { it <= MAX_AMOUNT_MINOR }
    }

    /** Matches the backend's signed SQL-decimal total parser, within JS integer precision. */
    fun parseLedgerTotal(text: String): Long {
        require(ledgerDecimal.matches(text)) { "Invalid ledger total" }
        val negative = text.startsWith('-')
        val parts = text.removePrefix("-").split('.', limit = 2)
        val digits = parts[0] + parts.getOrElse(1) { "" }.padEnd(2, '0')
        val signed = (if (negative) "-" else "") + digits
        return safe(signed.toLongOrNull() ?: throw ArithmeticException("Ledger total exceeds Long precision"))
    }

    fun formatMinor(value: Long): String {
        safe(value)
        val whole = kotlin.math.abs(value / 100)
        val fraction = kotlin.math.abs(value % 100).toString().padStart(2, '0')
        return (if (value < 0) "-" else "") + whole + "." + fraction
    }

    fun add(a: Long, b: Long): Long = safe(Math.addExact(safe(a), safe(b)))

    fun subtract(a: Long, b: Long): Long = safe(Math.subtractExact(safe(a), safe(b)))

    /** Checks each intermediate total; cancellation does not excuse an unsafe subtotal. */
    fun sum(values: Iterable<Long>): Long = values.fold(0L, ::add)

    private fun safe(value: Long): Long {
        if (value !in -MAX_SAFE_TOTAL_MINOR..MAX_SAFE_TOTAL_MINOR) {
            throw ArithmeticException("Ledger total exceeds backend safe integer precision")
        }
        return value
    }
}
