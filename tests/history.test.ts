import { expect, test } from "bun:test";
import {
	DEFAULT_HISTORY_FILTERS,
	filterLoadedExpenses,
	historyFiltersSchema,
	historyQuery,
	type ExpenseListItem,
} from "@/lib/history/filters";

test("URL filters normalize amounts and preserve search while dropping old page cursors", () => {
	const f = historyFiltersSchema.parse({
		q: "  dinner  ",
		category: "food",
		min: "01.0",
		max: "2.50",
		sort: "highest",
		cursor: "old",
	});
	expect(f.min).toBe("1.00");
	expect(historyQuery(f)).toBe("q=dinner&category=food&min=1.00&max=2.50&sort=highest");
	expect(historyQuery(DEFAULT_HISTORY_FILTERS)).toBe("");
	expect(historyQuery(f, "next")).toEndWith("cursor=next");
});
test.each([
	{ q: "x".repeat(101) },
	{ q: ["one", "two"] },
	{ category: "fake" },
	{ from: "2026-02-30" },
	{ from: "2026-12-01", to: "2026-11-30" },
	{ min: "2.00", max: "1.00" },
	{ min: "-1" },
	{ max: "100000000.00" },
	{ sort: "random" },
	{ cursor: "x".repeat(1801) },
])("rejects invalid or unbounded filters %j", (input) => {
	expect(historyFiltersSchema.safeParse(input).success).toBe(false);
});
test("local filtering uses literal descriptions, exact paise and Kolkata dates on loaded rows only", () => {
	const rows: ExpenseListItem[] = [
		{
			id: "a",
			description: "Save 100%_ today",
			amount: "10.01",
			category: "food",
			paidById: "alice",
			paidByName: "Alice",
			paidByImage: null,
			expenseDate: new Date("2026-11-30T18:29:59Z"),
		},
		{
			id: "b",
			description: "Save 100XX today",
			amount: "10.02",
			category: "other",
			paidById: "bob",
			paidByName: "Bob",
			paidByImage: null,
			expenseDate: new Date("2026-11-30T18:30:00Z"),
		},
	];
	const f = historyFiltersSchema.parse({
		q: "100%_",
		category: "food",
		payer: "alice",
		from: "2026-11-30",
		to: "2026-11-30",
		min: "10.01",
		max: "10.01",
	});
	expect(filterLoadedExpenses(rows, f).map((r) => r.id)).toEqual(["a"]);
	expect(filterLoadedExpenses(rows, historyFiltersSchema.parse({ from: "2026-12-01" })).map((r) => r.id)).toEqual([
		"b",
	]);
	expect(filterLoadedExpenses(rows, historyFiltersSchema.parse({ sort: "highest" })).map((r) => r.id)).toEqual([
		"b",
		"a",
	]);
});
