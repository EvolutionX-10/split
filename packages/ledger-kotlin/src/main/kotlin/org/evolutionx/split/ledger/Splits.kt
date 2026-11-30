package org.evolutionx.split.ledger

const val MAX_SPLIT_PARTICIPANTS: Int = 100
const val PERCENTAGE_TOTAL_BASIS_POINTS: Int = 10_000

enum class SplitType { EQUAL, PERCENTAGE, EXACT }

data class Participant(
    val userId: String,
    val basisPoints: Int? = null,
    val amountMinor: String? = null,
)

data class SplitInput(
    val amountMinor: String,
    val splitType: SplitType,
    val splits: List<Participant>,
    val currency: String = "INR",
)

data class Share(val userId: String, val amountMinor: Long)

enum class FailureField(val wireValue: String) {
    AMOUNT("amount"), MEMBERS("members"), SPLITS("splits"),
}

enum class RemainingUnit(val wireValue: String) {
    MINOR("minor"), BASIS_POINTS("basisPoints"),
}

data class Remaining(val value: Long, val unit: RemainingUnit)

sealed interface SplitResult {
    data class Success(val shares: List<Share>) : SplitResult
    data class Failure(val field: FailureField, val remaining: Remaining? = null) : SplitResult
}

/**
 * Portable v1 allocation. User IDs use exact JVM String equality and UTF-16 ordering;
 * there is no trimming, Unicode normalization, case folding, or locale comparison.
 * This is calculation validation, not membership or request authorization.
 */
fun calculateSplits(input: SplitInput): SplitResult {
    val total = MinorMoney.parseMinor(input.amountMinor)
    if (input.currency != "INR" || total == null || total == 0L) {
        return SplitResult.Failure(FailureField.AMOUNT)
    }
    val participants = input.splits.toList()
    if (participants.isEmpty() || participants.size > MAX_SPLIT_PARTICIPANTS ||
        participants.any { it.userId.isEmpty() } ||
        participants.map { it.userId }.toSet().size != participants.size
    ) {
        return SplitResult.Failure(FailureField.MEMBERS)
    }
    val shares = when (input.splitType) {
        SplitType.EXACT -> {
            val values = mutableListOf<Long>()
            for (participant in participants) {
                if (participant.basisPoints != null) return SplitResult.Failure(FailureField.SPLITS)
                val value = participant.amountMinor?.let(MinorMoney::parseMinor)
                    ?: return SplitResult.Failure(FailureField.SPLITS)
                values.add(value)
            }
            val remaining = Math.subtractExact(total, MinorMoney.sum(values))
            if (remaining != 0L) {
                return SplitResult.Failure(FailureField.SPLITS, Remaining(remaining, RemainingUnit.MINOR))
            }
            values
        }
        SplitType.EQUAL, SplitType.PERCENTAGE -> {
            val weights = mutableListOf<Long>()
            for (participant in participants) {
                if (participant.amountMinor != null) return SplitResult.Failure(FailureField.SPLITS)
                val weight = if (input.splitType == SplitType.EQUAL) {
                    if (participant.basisPoints != null) return SplitResult.Failure(FailureField.SPLITS)
                    1L
                } else {
                    val basisPoints = participant.basisPoints
                    if (basisPoints == null || basisPoints !in 0..PERCENTAGE_TOTAL_BASIS_POINTS) {
                        return SplitResult.Failure(FailureField.SPLITS)
                    }
                    basisPoints.toLong()
                }
                weights.add(weight)
            }
            val denominator = MinorMoney.sum(weights)
            if (input.splitType == SplitType.PERCENTAGE && denominator != PERCENTAGE_TOTAL_BASIS_POINTS.toLong()) {
                val remaining = Math.subtractExact(PERCENTAGE_TOTAL_BASIS_POINTS.toLong(), denominator)
                return SplitResult.Failure(FailureField.SPLITS, Remaining(remaining, RemainingUnit.BASIS_POINTS))
            }
            val products = weights.map { Math.multiplyExact(total, it) }
            val values = products.map { it / denominator }.toMutableList()
            val remaining = Math.subtractExact(total, MinorMoney.sum(values))
            val order = participants.indices.sortedWith(
                compareByDescending<Int> { products[it] % denominator }
                    .thenBy { participants[it].userId },
            )
            check(remaining >= 0L && remaining < participants.size.toLong())
            repeat(Math.toIntExact(remaining)) { index ->
                val participantIndex = order[index]
                values[participantIndex] = Math.addExact(values[participantIndex], 1L)
            }
            values
        }
    }
    return SplitResult.Success(participants.mapIndexed { index, participant -> Share(participant.userId, shares[index]) })
}
