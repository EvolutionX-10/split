import { cpus } from "node:os";
import { reduceAnalytics, type AnalyticsLedger } from "../src/lib/ledger/analytics";

// Preserves the old chart's nested lookup for a calculation-only comparison.
// It omits payments/opening balances and therefore does less work than the new reducer.
function legacyBalance(ledger: AnalyticsLedger) {
	const daily: Record<string, number> = {};
	for (const e of ledger.expenses) {
		const day = e.expenseDate.toISOString().slice(0, 10);
		const mine = ledger.splits.find((s) => s.expenseId === e.id && s.userId === "member-0");
		daily[day] = (daily[day] ?? 0) + (e.paidBy === "member-0" ? Number(e.amount) : 0) - Number(mine?.owedAmount ?? 0);
	}
	return Object.values(daily).reduce((a, b) => a + b, 0);
}
const cases = [
	[100, 2],
	[100, 10],
	[100, 50],
	[1000, 2],
	[1000, 10],
	[1000, 50],
	[10000, 10],
];
const results = [];
let checksum = 0;
for (const [expenses, members] of cases) {
	const ledger: AnalyticsLedger = { expenses: [], splits: [], settlements: [] };
	for (let i = 0; i < expenses; i++) {
		const id = String(i);
		ledger.expenses.push({
			id,
			amount: "100.00",
			paidBy: "member-0",
			paidByName: "Member 0",
			category: "food",
			expenseDate: new Date(`2026-11-${String((i % 28) + 1).padStart(2, "0")}T12:00:00Z`),
		});
		for (let j = 0; j < members; j++)
			ledger.splits.push({
				expenseId: id,
				userId: `member-${j}`,
				owedAmount: (100 / members).toFixed(2),
				isSettled: false,
			});
		if (i % 10 === 0)
			ledger.settlements.push({
				fromUserId: "member-1",
				toUserId: "member-0",
				amount: "1.00",
				settledAt: new Date("2026-11-30T12:00:00Z"),
			});
	}
	for (const implementation of ["legacy nested lookup", "indexed outstanding reducer"] as const) {
		const run = () =>
			implementation === "legacy nested lookup"
				? legacyBalance(ledger)
				: reduceAnalytics(ledger, "member-0", "all", "2026-11-30").outstandingMinor;
		for (let i = 0; i < 2; i++) run();
		const timings = [];
		for (let i = 0; i < 9; i++) {
			const start = performance.now();
			checksum += run();
			timings.push(performance.now() - start);
		}
		timings.sort((a, b) => a - b);
		results.push({
			expenses,
			members,
			splits: ledger.splits.length,
			payments: ledger.settlements.length,
			implementation,
			p50_ms: timings[4],
			p95_ms: timings[8],
		});
	}
}
console.log(
	JSON.stringify(
		{
			runtime: `Bun ${Bun.version}`,
			cpu: cpus()[0]?.model,
			warmup: 2,
			samples: 9,
			scope:
				"Calculation only; p95 is the maximum of nine local samples, not field performance or a CI gate. Legacy excludes settlements/opening balances; new reducer computes summaries and outstanding history. Excludes DB, transport and rendering.",
			checksum,
			results,
		},
		null,
		2,
	),
);
