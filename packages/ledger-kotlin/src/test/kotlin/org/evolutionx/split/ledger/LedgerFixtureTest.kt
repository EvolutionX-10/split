package org.evolutionx.split.ledger

import java.nio.file.Files
import java.nio.file.Path
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.DynamicTest
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.TestFactory

class LedgerFixtureTest {
    private val corpus: JsonObject = run {
        val path = System.getProperty("ledger.fixtures.path")
            ?: System.getenv("LEDGER_FIXTURES_PATH")
            ?: "../../fixtures/ledger-v1.json"
        Json.parseToJsonElement(Files.readString(Path.of(path), Charsets.UTF_8)).jsonObject
    }

    @Test
    fun `fixture version limits and identifiers are explicit`() {
        assertEquals("1", corpus.getValue("specVersion").jsonPrimitive.content)
        assertEquals("INR", corpus.getValue("currency").jsonPrimitive.content)
        val limits = corpus.getValue("limits").jsonObject
        assertEquals(MinorMoney.MAX_AMOUNT_MINOR.toString(), limits.getValue("maximumAmountMinor").jsonPrimitive.content)
        assertEquals(MAX_SPLIT_PARTICIPANTS, limits.getValue("maximumParticipants").jsonPrimitive.int)
        assertEquals(PERCENTAGE_TOTAL_BASIS_POINTS, limits.getValue("percentageTotalBasisPoints").jsonPrimitive.int)
        assertEquals(LedgerInstants.REPORT_TIME_ZONE, corpus.getValue("reportTimeZone").jsonPrimitive.content)
        assertEquals(20, corpus.getValue("splitCases").jsonArray.size)
        assertEquals(5, corpus.getValue("instantCases").jsonArray.size)
        val ids = (corpus.getValue("splitCases").jsonArray + corpus.getValue("instantCases").jsonArray)
            .map { it.jsonObject.getValue("id").jsonPrimitive.content }
        assertEquals(25, ids.toSet().size)
    }

    @TestFactory
    fun `shared split fixtures`(): List<DynamicTest> = corpus.getValue("splitCases").jsonArray.map { entry ->
        val fixture = entry.jsonObject
        DynamicTest.dynamicTest(fixture.getValue("id").jsonPrimitive.content) {
            val input = fixture.getValue("input").jsonObject
            val type = when (input.getValue("splitType").jsonPrimitive.content) {
                "equal" -> SplitType.EQUAL
                "percentage" -> SplitType.PERCENTAGE
                "exact" -> SplitType.EXACT
                else -> error("Unknown fixture split type")
            }
            val result = calculateSplits(SplitInput(
                amountMinor = input.getValue("amountMinor").jsonPrimitive.content,
                splitType = type,
                currency = input.getValue("currency").jsonPrimitive.content,
                splits = input.getValue("splits").jsonArray.map {
                    val participant = it.jsonObject
                    Participant(
                        userId = participant.getValue("userId").jsonPrimitive.content,
                        basisPoints = participant["basisPoints"]?.jsonPrimitive?.int,
                        amountMinor = participant["amountMinor"]?.jsonPrimitive?.content,
                    )
                },
            ))
            val actual = when (result) {
                is SplitResult.Success -> buildJsonObject {
                    put("ok", true)
                    put("shares", buildJsonArray {
                        result.shares.forEach { share -> add(buildJsonObject {
                            put("userId", share.userId)
                            put("amountMinor", share.amountMinor.toString())
                        }) }
                    })
                }
                is SplitResult.Failure -> buildJsonObject {
                    put("ok", false)
                    put("field", result.field.wireValue)
                    result.remaining?.let { remaining -> put("remaining", buildJsonObject {
                        put("value", remaining.value.toString())
                        put("unit", remaining.unit.wireValue)
                    }) }
                }
            }
            // Expected outputs remain literal values read from the one shared JSON file.
            assertEquals(fixture.getValue("expected"), actual)
        }
    }

    @TestFactory
    fun `shared instant fixtures`(): List<DynamicTest> = corpus.getValue("instantCases").jsonArray.map { entry ->
        val fixture = entry.jsonObject
        DynamicTest.dynamicTest(fixture.getValue("id").jsonPrimitive.content) {
            val input = fixture.getValue("input").jsonObject.getValue("instant").jsonPrimitive.content
            val instant = LedgerInstants.normalizeExplicit(input)
            val actual = buildJsonObject {
                put("ok", instant != null)
                if (instant != null) {
                    put("canonicalUtc", LedgerInstants.canonicalUtc(instant))
                    put("reportDay", LedgerInstants.reportDay(instant))
                }
            }
            assertEquals(fixture.getValue("expected"), actual)
        }
    }
}
