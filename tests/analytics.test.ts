import { describe, expect, test } from "bun:test";
import { parseLedgerTotal, addMoney } from "@/lib/ledger/money";
import { reduceAnalytics, periodStart, type AnalyticsLedger } from "@/lib/ledger/analytics";

const empty = (): AnalyticsLedger => ({ expenses: [], splits: [], settlements: [] });
const today = "2026-11-30";
function bill(id: string, date: string, amount = "100.00", payer = "alice") {
	return { id, amount, paidBy: payer, paidByName: payer, category: "food", expenseDate: new Date(date) };
}
function share(expenseId: string, userId = "bob", owedAmount = "100.00", isSettled = false) {
	return { expenseId, userId, owedAmount, isSettled };
}
function payment(date: string, amount = "100.00", fromUserId = "bob", toUserId = "alice") {
	return { fromUserId, toUserId, amount, settledAt: new Date(date) };
}

describe("outstanding analytics", () => {
	test("a payment-only period carries older debt and reaches zero", () => {
		const data = empty();
		data.expenses.push(bill("old", "2026-10-01T12:00:00Z"));
		data.splits.push(share("old"));
		data.settlements.push(payment("2026-11-25T12:00:00Z"));
		const result = reduceAnalytics(data, "alice", "week", today);
		expect(result.summary).toEqual({ totalSpentMinor: 0, youPaidMinor: 0, yourShareMinor: 0 });
		expect(result.openingBalanceMinor).toBe(10000);
		expect(result.outstandingMinor).toBe(0);
		expect(result.balanceOverTime).toEqual([
			{ date: "2026-11-23", balanceMinor: 10000 },
			{ date: "2026-11-25", balanceMinor: 0 },
			{ date: today, balanceMinor: 0 },
		]);
	});
	test("partial and excess payments preserve signed balances for both participants", () => {
		const data = {
			expenses: [bill("bill", "2026-11-24T12:00:00Z")],
			splits: [share("bill")],
			settlements: [payment("2026-11-25T12:00:00Z", "40.01"), payment("2026-11-26T12:00:00Z", "70.02")],
		};
		const a = reduceAnalytics(data, "alice", "week", today);
		const b = reduceAnalytics(data, "bob", "week", today);
		expect(a.balanceOverTime.map((p) => p.balanceMinor)).toEqual([0, 10000, 5999, -1003, -1003]);
		expect(a.outstandingMinor).toBe(-b.outstandingMinor);
		expect(a.summary.totalSpentMinor).toBe(10000);
	});
	test("period summaries exclude earlier expenses while opening debt includes earlier payments", () => {
		const data = {
			expenses: [bill("old", "2026-10-01T12:00:00Z"), bill("new", "2026-11-24T00:00:00Z", "0.03", "bob")],
			splits: [share("old"), share("new", "alice", "0.03")],
			settlements: [payment("2026-10-02T12:00:00Z", "40.00")],
		};
		const r = reduceAnalytics(data, "alice", "week", today);
		expect(r.openingBalanceMinor).toBe(6000);
		expect(r.outstandingMinor).toBe(5997);
		expect(r.summary).toEqual({ totalSpentMinor: 3, youPaidMinor: 0, yourShareMinor: 3 });
		expect(r.byCategory).toEqual([{ category: "food", amountMinor: 3 }]);
	});
	test("Kolkata midnight groups UTC-neighbor events into the correct report days", () => {
		const data = {
			expenses: [bill("a", "2026-11-23T18:29:59Z", "0.01"), bill("b", "2026-11-23T18:30:00Z", "0.02")],
			splits: [share("a", "bob", "0.01"), share("b", "bob", "0.02")],
			settlements: [payment("2026-11-24T18:30:00Z", "0.03")],
		};
		const r = reduceAnalytics(data, "alice", "week", today);
		expect(r.openingBalanceMinor).toBe(1);
		expect(r.summary.totalSpentMinor).toBe(2);
		expect(r.balanceOverTime).toContainEqual({ date: "2026-11-24", balanceMinor: 3 });
		expect(r.balanceOverTime).toContainEqual({ date: "2026-11-25", balanceMinor: 0 });
	});
	test("legacy settled shares and payer's own share do not contribute outstanding debt", () => {
		const data = {
			expenses: [bill("a", "2026-11-25T12:00:00Z", "100.00")],
			splits: [share("a", "alice", "20.00"), share("a", "bob", "30.00", true), share("a", "carol", "50.00")],
			settlements: [],
		};
		const r = reduceAnalytics(data, "alice", "all", today);
		expect(r.summary).toEqual({ totalSpentMinor: 10000, youPaidMinor: 10000, yourShareMinor: 2000 });
		expect(r.outstandingMinor).toBe(5000);
	});
	test("former payers remain represented and future-dated expenses remain explicit", () => {
		const data = {
			expenses: [bill("future", "2027-01-01T12:00:00Z", "0.01", "former")],
			splits: [share("future", "alice", "0.01")],
			settlements: [],
		};
		const r = reduceAnalytics(data, "alice", "month", today);
		expect(r.byMember).toEqual([{ userId: "former", name: "former", amountMinor: 1 }]);
		expect(r.range.hasFutureEntries).toBe(true);
		expect(r.range.end).toBe("2027-01-01");
		expect(r.outstandingMinor).toBe(-1);
	});
	test("an empty ledger and a settlement-only ledger both produce meaningful balances", () => {
		const r = reduceAnalytics(empty(), "alice", "all", today);
		expect(r.balanceOverTime.map((p) => p.balanceMinor)).toEqual([0, 0]);
		const data = empty();
		data.settlements.push(payment("2026-11-28T12:00:00Z", "12.34", "alice", "bob"));
		expect(reduceAnalytics(data, "alice", "month", today).outstandingMinor).toBe(1234);
	});
	test("ledger input order cannot change daily totals or stable payer/category order", () => {
		const data = {
			expenses: [bill("a", "2026-11-25T12:00:00Z", "0.01"), bill("b", "2026-11-25T12:00:00Z", "0.02", "bob")],
			splits: [share("a", "bob", "0.01"), share("b", "alice", "0.02")],
			settlements: [payment("2026-11-25T12:00:00Z", "0.03")],
		};
		expect(reduceAnalytics(data, "alice", "all", today)).toEqual(
			reduceAnalytics(
				{
					expenses: [...data.expenses].reverse(),
					splits: [...data.splits].reverse(),
					settlements: [...data.settlements].reverse(),
				},
				"alice",
				"all",
				today,
			),
		);
	});
	test("1,000 maximum-sized expenses preserve exact paise and all-period conservation", () => {
		const data = empty();
		for (let i = 0; i < 1000; i++) {
			data.expenses.push(bill(String(i), "2026-11-25T12:00:00Z", "99999999.99"));
			data.splits.push(share(String(i), "bob", "99999999.99"));
		}
		const r = reduceAnalytics(data, "alice", "all", today);
		expect(r.outstandingMinor).toBe(9_999_999_999_000);
		expect(r.summary.totalSpentMinor).toBe(r.byCategory.reduce((s, v) => s + v.amountMinor, 0));
		expect(r.summary.totalSpentMinor).toBe(r.byMember.reduce((s, v) => s + v.amountMinor, 0));
	});
});

test("calendar ranges clamp month ends and leap years and include seven days for Week", () => {
	expect(periodStart("week", "2026-11-30")).toBe("2026-11-24");
	expect(periodStart("month", "2026-03-31")).toBe("2026-02-28");
	expect(periodStart("month", "2024-03-31")).toBe("2024-02-29");
	expect(periodStart("year", "2024-02-29")).toBe("2023-02-28");
	expect(periodStart("6months", "2026-08-31")).toBe("2026-02-28");
});

test("seeded ledgers conserve net debt and reconcile gross totals for every member", () => {
	let seed = 173;
	const random = () => {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		return seed;
	};
	for (let fixture = 0; fixture < 100; fixture++) {
		const count = 2 + (random() % 9);
		const users = Array.from({ length: count }, (_, i) => `person-${i}`);
		const data = empty();
		let total = 0;
		for (let i = 0; i < 20; i++) {
			const amount = 1 + (random() % 100000);
			const id = String(i);
			const payer = users[random() % count];
			total += amount;
			data.expenses.push(
				bill(
					id,
					`2026-11-${String(1 + (random() % 28)).padStart(2, "0")}T12:00:00Z`,
					`${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, "0")}`,
					payer,
				),
			);
			for (let j = 0; j < count; j++) {
				const minor = Math.floor(amount / count) + (j < amount % count ? 1 : 0);
				data.splits.push(share(id, users[j], `${Math.floor(minor / 100)}.${String(minor % 100).padStart(2, "0")}`));
			}
			const from = random() % count;
			const to = (from + 1 + (random() % (count - 1))) % count;
			data.settlements.push(payment("2026-11-29T12:00:00Z", "10.01", users[from], users[to]));
		}
		const results = users.map((user) => reduceAnalytics(data, user, "all", today));
		expect(results.reduce((sum, r) => sum + r.outstandingMinor, 0)).toBe(0);
		expect(results.reduce((sum, r) => sum + r.summary.yourShareMinor, 0)).toBe(total);
		expect(results.reduce((sum, r) => sum + r.summary.youPaidMinor, 0)).toBe(total);
		for (const result of results) {
			expect(result.balanceOverTime.at(-1)?.balanceMinor).toBe(result.outstandingMinor);
			expect(result.byCategory.reduce((sum, c) => sum + c.amountMinor, 0)).toBe(total);
		}
	}
});

test("SQL numeric totals retain paise beyond per-expense bounds and refuse unsafe integers", () => {
	expect(parseLedgerTotal("199999999.98")).toBe(19999999998);
	expect(parseLedgerTotal("-0.01")).toBe(-1);
	expect(parseLedgerTotal("90071992547409.91")).toBe(Number.MAX_SAFE_INTEGER);
	expect(() => parseLedgerTotal("90071992547409.92")).toThrow("precision");
	expect(() => parseLedgerTotal("1e10")).toThrow("Invalid ledger total");
	expect(() => addMoney(Number.MAX_SAFE_INTEGER, 1)).toThrow("precision");
});
