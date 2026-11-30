import { describe, expect, test } from "bun:test";
import corpusJson from "../fixtures/ledger-v1.json";
import { formatMoney, MAX_MONEY_MINOR } from "@/lib/ledger/money";
import { calculateSplits, MAX_SPLIT_PARTICIPANTS, type SplitInput } from "@/lib/ledger/splits";
import { reportDay, REPORT_TIME_ZONE } from "@/lib/dates";
import { addExpenseInputSchema } from "@/lib/validation/ledger";

type ExpectedSplit =
	| { ok: true; shares: { userId: string; amountMinor: string }[] }
	| { ok: false; field: "amount" | "members" | "splits"; remaining?: { unit: "minor" | "basisPoints"; value: string } };
type Corpus = {
	specVersion: string;
	currency: string;
	limits: { maximumAmountMinor: string; maximumParticipants: number; percentageTotalBasisPoints: number };
	reportTimeZone: string;
	splitCases: {
		id: string;
		input: {
			currency: string;
			amountMinor: string;
			splitType: SplitInput["splitType"];
			splits: { userId: string; amountMinor?: string; basisPoints?: number }[];
		};
		expected: ExpectedSplit;
	}[];
	instantCases: {
		id: string;
		input: { instant: string };
		expected: { ok: true; canonicalUtc: string; reportDay: string } | { ok: false };
	}[];
};
const corpus = corpusJson as Corpus;

test("portable fixture version, limits and case identifiers are explicit", () => {
	expect(corpus.specVersion).toBe("1");
	expect(corpus.currency).toBe("INR");
	expect(corpus.limits.maximumAmountMinor).toBe(String(MAX_MONEY_MINOR));
	expect(corpus.limits.maximumParticipants).toBe(MAX_SPLIT_PARTICIPANTS);
	expect(corpus.limits.percentageTotalBasisPoints).toBe(10000);
	expect(corpus.reportTimeZone).toBe(REPORT_TIME_ZONE);
	const ids = [...corpus.splitCases, ...corpus.instantCases].map(({ id }) => id);
	expect(ids.length).toBeGreaterThan(0);
	expect(new Set(ids).size).toBe(ids.length);
});

describe("language-neutral ledger v1 split fixtures", () => {
	for (const fixture of corpus.splitCases) {
		test(fixture.id, () => {
			expect(fixture.input.currency).toBe(corpus.currency);
			// Adapt portable units to the existing calculator; expected shares stay literal JSON constants.
			const result = calculateSplits({
				amount: formatMoney(Number(fixture.input.amountMinor)),
				splitType: fixture.input.splitType,
				splits: fixture.input.splits.map(({ userId, amountMinor, basisPoints }) => ({
					userId,
					...(amountMinor !== undefined ? { amount: formatMoney(Number(amountMinor)) } : {}),
					...(basisPoints !== undefined ? { percentage: formatMoney(basisPoints) } : {}),
				})),
			});
			const actual: ExpectedSplit = result.ok
				? {
						ok: true,
						shares: result.shares.map(({ userId, minor }) => ({ userId, amountMinor: String(minor) })),
					}
				: {
						ok: false,
						field: result.field,
						...(result.remaining
							? {
									remaining: {
										unit: result.remaining.unit === "paise" ? "minor" : "basisPoints",
										value: String(result.remaining.value),
									},
								}
							: {}),
					};
			expect(actual).toEqual(fixture.expected);
		});
	}
});

describe("language-neutral ledger v1 instant normalization fixtures", () => {
	for (const fixture of corpus.instantCases) {
		test(fixture.id, () => {
			// These are client/legacy normalization inputs, not the stricter v1 request timestamp shape.
			const parsed = addExpenseInputSchema.shape.expenseDate.safeParse(fixture.input.instant);
			const actual = parsed.success
				? { ok: true, canonicalUtc: parsed.data.toISOString(), reportDay: reportDay(parsed.data) }
				: { ok: false };
			expect(actual).toEqual(fixture.expected);
		});
	}
});
