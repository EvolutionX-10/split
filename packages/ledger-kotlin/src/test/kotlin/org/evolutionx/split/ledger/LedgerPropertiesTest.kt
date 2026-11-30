package org.evolutionx.split.ledger

import kotlin.random.Random
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

class LedgerPropertiesTest {
    private fun success(input: SplitInput): List<Share> {
        val result = calculateSplits(input)
        assertTrue(result is SplitResult.Success, "Expected successful allocation")
        return (result as SplitResult.Success).shares
    }

    @Test
    fun `seeded equal and percentage allocations conserve totals and survive permutations`() {
        val random = Random(0x5A117)
        repeat(300) {
            val count = random.nextInt(1, MAX_SPLIT_PARTICIPANTS + 1)
            val total = random.nextLong(1, MinorMoney.MAX_AMOUNT_MINOR + 1)
            val cuts = (listOf(0, 10_000) + List(count - 1) { random.nextInt(0, 10_001) }).sorted()
            val participants = List(count) { index ->
                Participant("member-" + index.toString().padStart(3, '0'), cuts[index + 1] - cuts[index])
            }
            for (type in listOf(SplitType.EQUAL, SplitType.PERCENTAGE)) {
                val members = if (type == SplitType.EQUAL) participants.map { Participant(it.userId) } else participants
                val input = SplitInput(total.toString(), type, members.shuffled(random))
                val shares = success(input)
                assertEquals(total, MinorMoney.sum(shares.map { it.amountMinor }))
                assertEquals(input.splits.map { it.userId }, shares.map { it.userId })
                assertTrue(shares.all { it.amountMinor in 0..total })
                val shuffled = input.copy(splits = input.splits.shuffled(random))
                val permuted = success(shuffled)
                assertEquals(shuffled.splits.map { it.userId }, permuted.map { it.userId })
                assertEquals(shares.associate { it.userId to it.amountMinor }, permuted.associate { it.userId to it.amountMinor })
            }
        }
    }

    @Test
    fun `seeded exact allocations preserve explicit shares in any order`() {
        val random = Random(0xE7AC7)
        repeat(150) {
            val count = random.nextInt(1, 101)
            val total = random.nextLong(1, MinorMoney.MAX_AMOUNT_MINOR + 1)
            val cuts = (listOf(0L, total) + List(count - 1) { random.nextLong(0, total + 1) }).sorted()
            val members = List(count) { Participant("member-$it", amountMinor = (cuts[it + 1] - cuts[it]).toString()) }.shuffled(random)
            val actual = success(SplitInput(total.toString(), SplitType.EXACT, members))
            assertEquals(members.map { Share(it.userId, it.amountMinor!!.toLong()) }, actual)
            assertEquals(total, MinorMoney.sum(actual.map { it.amountMinor }))
        }
    }

    @Test
    fun `one hundred participants retain zero shares and one hundred one are rejected`() {
        val members = List(100) { Participant("member-" + it.toString().padStart(3, '0')) }.reversed()
        val actual = success(SplitInput("1", SplitType.EQUAL, members))
        assertEquals(100, actual.size)
        assertEquals(Share("member-000", 1), actual.single { it.amountMinor != 0L })
        assertEquals(99, actual.count { it.amountMinor == 0L })
        assertEquals(SplitResult.Failure(FailureField.MEMBERS), calculateSplits(SplitInput("1", SplitType.EQUAL, members + Participant("extra"))))
    }

    @Test
    fun `maximum totals use checked integer products and preserve zero-weight participants`() {
        val input = SplitInput(MinorMoney.MAX_AMOUNT_MINOR.toString(), SplitType.PERCENTAGE,
            listOf(Participant("zero", 0), Participant("all", 10_000)))
        assertEquals(listOf(Share("zero", 0), Share("all", MinorMoney.MAX_AMOUNT_MINOR)), success(input))
        assertEquals(MinorMoney.MAX_AMOUNT_MINOR, MinorMoney.sum(success(input).map { it.amountMinor }))
    }

    @Test
    fun `identities use exact UTF16 sequence comparison including prefixes and accents`() {
        val ids = listOf("\uE000", "\uD800\uDC00", "é", "e\u0301", "a", "a ", " A", "A")
        val result = success(SplitInput("1", SplitType.EQUAL, ids.map { Participant(it) }))
        assertEquals(ids, result.map { it.userId })
        assertEquals(" A", result.single { it.amountMinor != 0L }.userId)
        val supplementary = success(SplitInput("1", SplitType.EQUAL,
            listOf(Participant("\uE000"), Participant("\uD800\uDC00"))))
        assertEquals(listOf(0L, 1L), supplementary.map { it.amountMinor })
        val prefix = success(SplitInput("1", SplitType.EQUAL, listOf(Participant("a "), Participant("a"))))
        assertEquals(listOf(0L, 1L), prefix.map { it.amountMinor })
        for (members in listOf(listOf(Participant("")), listOf(Participant("a"), Participant("a")))) {
            assertEquals(SplitResult.Failure(FailureField.MEMBERS), calculateSplits(SplitInput("1", SplitType.EQUAL, members)))
        }
    }

    @Test
    fun `minor amounts reject signs whitespace Unicode digits exponents and overflow`() {
        val invalid = listOf("", "+1", "-1", "01", "00", " 1", "1 ", "1.0", "1e2", "1_000", "١", "１", "0x10", "10000000000", "9223372036854775808", "9".repeat(500))
        for (text in invalid) {
            assertNull(MinorMoney.parseMinor(text), text)
            assertEquals(SplitResult.Failure(FailureField.AMOUNT), calculateSplits(SplitInput(text, SplitType.EQUAL, listOf(Participant("a")))), text)
            assertEquals(SplitResult.Failure(FailureField.SPLITS), calculateSplits(SplitInput("1", SplitType.EXACT, listOf(Participant("a", amountMinor = text)))), text)
        }
        assertEquals(0L, MinorMoney.parseMinor("0"))
    }

    @Test
    fun `missing or extraneous values do not inherit legacy zero defaults`() {
        val invalid = listOf(
            SplitInput("1", SplitType.EXACT, listOf(Participant("a"))),
            SplitInput("1", SplitType.PERCENTAGE, listOf(Participant("a"))),
            SplitInput("1", SplitType.PERCENTAGE, listOf(Participant("a", -1))),
            SplitInput("1", SplitType.PERCENTAGE, listOf(Participant("a", 10_001))),
            SplitInput("1", SplitType.EQUAL, listOf(Participant("a", 10_000))),
            SplitInput("1", SplitType.EQUAL, listOf(Participant("a", amountMinor = "1"))),
            SplitInput("1", SplitType.EXACT, listOf(Participant("a", 0, "1"))),
            SplitInput("1", SplitType.PERCENTAGE, listOf(Participant("a", 10_000, "1"))),
        )
        invalid.forEach { assertEquals(SplitResult.Failure(FailureField.SPLITS), calculateSplits(it)) }
        assertEquals(SplitResult.Failure(FailureField.SPLITS, Remaining(-1, RemainingUnit.BASIS_POINTS)),
            calculateSplits(SplitInput("1", SplitType.PERCENTAGE, listOf(Participant("a", 5_000), Participant("b", 5_001)))))
        assertEquals(SplitResult.Failure(FailureField.AMOUNT), calculateSplits(SplitInput("1", SplitType.EQUAL, listOf(Participant("a")), "USD")))
    }

    @Test
    fun `aggregate helpers reject backend precision loss and signed Long extremes`() {
        val limit = MinorMoney.MAX_SAFE_TOTAL_MINOR
        assertEquals(limit, MinorMoney.parseLedgerTotal("90071992547409.91"))
        assertEquals(-limit, MinorMoney.parseLedgerTotal("-90071992547409.91"))
        assertEquals("90071992547409.91", MinorMoney.formatMinor(limit))
        assertEquals("-0.01", MinorMoney.formatMinor(-1))
        assertEquals(0L, MinorMoney.parseLedgerTotal("-0.00"))
        assertEquals(0L, MinorMoney.add(limit, -limit))
        assertEquals(-2L, MinorMoney.subtract(-1, 1))
        assertEquals(3L, MinorMoney.sum(listOf(1, 2, 3, -3)))
        for (work in listOf<() -> Unit>(
            { MinorMoney.add(limit, 1) }, { MinorMoney.add(-limit, -1) },
            { MinorMoney.subtract(-limit, 1) }, { MinorMoney.subtract(limit, -1) },
            { MinorMoney.sum(listOf(limit, 1, -1)) },
            { MinorMoney.add(Long.MAX_VALUE, 1) }, { MinorMoney.subtract(Long.MIN_VALUE, 1) },
            { MinorMoney.formatMinor(Long.MIN_VALUE) },
            { MinorMoney.parseLedgerTotal("90071992547409.92") },
            { MinorMoney.parseLedgerTotal("-90071992547409.92") },
            { MinorMoney.parseLedgerTotal("9223372036854775808.00") },
        )) assertThrows(ArithmeticException::class.java) { work() }
        for (text in listOf("1e3", "+1", " 1", "1.001", "1,000", "١")) {
            assertThrows(IllegalArgumentException::class.java) { MinorMoney.parseLedgerTotal(text) }
        }
    }
}
