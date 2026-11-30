import { reportDay, shiftDay, shiftMonths, REPORT_TIME_ZONE } from "@/lib/dates";
import { parseMoney, addMoney as add } from "./money";

export const PERIODS = ["week", "month", "6months", "year", "all"] as const;
export type Period = (typeof PERIODS)[number];
export type AnalyticsLedger = {
	expenses: {
		id: string;
		amount: string;
		category: string;
		paidBy: string;
		paidByName: string | null;
		expenseDate: Date;
	}[];
	splits: { expenseId: string; userId: string; owedAmount: string; isSettled: boolean }[];
	settlements: { fromUserId: string; toUserId: string; amount: string; settledAt: Date }[];
};
function money(value: string) {
	const minor = parseMoney(value);
	if (minor === null) throw new Error("Invalid ledger amount");
	return minor;
}
export function periodStart(period: Period, today: string) {
	switch (period) {
		case "week":
			return shiftDay(today, -6);
		case "month":
			return shiftMonths(today, -1);
		case "6months":
			return shiftMonths(today, -6);
		case "year":
			return shiftMonths(today, -12);
		case "all":
			return null;
	}
}

// O(expenses + splits + payments), followed by sorting the distinct event days.
// Shares, rather than recomputed historical allocations, remain authoritative.
export function reduceAnalytics(ledger: AnalyticsLedger, userId: string, period: Period, today: string) {
	const start = periodStart(period, today);
	const expenses = new Map(ledger.expenses.map((e) => [e.id, { ...e, day: reportDay(e.expenseDate) }]));
	const categories = new Map<string, number>();
	const members = new Map<string, { userId: string; name: string; amountMinor: number }>();
	const daily = new Map<string, number>();
	let hasLegacySettledShares = false;
	let totalSpentMinor = 0,
		youPaidMinor = 0,
		yourShareMinor = 0;
	let firstDay = today,
		lastDay = today,
		hasFutureEntries = false;
	const event = (day: string, delta: number) => {
		firstDay = day < firstDay ? day : firstDay;
		lastDay = day > lastDay ? day : lastDay;
		hasFutureEntries ||= day > today;
		daily.set(day, add(daily.get(day) ?? 0, delta));
	};
	for (const e of expenses.values()) {
		event(e.day, 0);
		if (start && e.day < start) continue;
		const minor = money(e.amount);
		totalSpentMinor = add(totalSpentMinor, minor);
		if (e.paidBy === userId) youPaidMinor = add(youPaidMinor, minor);
		categories.set(e.category, add(categories.get(e.category) ?? 0, minor));
		const member = members.get(e.paidBy) ?? {
			userId: e.paidBy,
			name: e.paidBy === userId ? "You" : (e.paidByName ?? "Unknown member"),
			amountMinor: 0,
		};
		member.amountMinor = add(member.amountMinor, minor);
		members.set(e.paidBy, member);
	}
	for (const split of ledger.splits) {
		const e = expenses.get(split.expenseId);
		if (!e) throw new Error("Split has no expense");
		const minor = money(split.owedAmount);
		if (split.userId === userId && (!start || e.day >= start)) yourShareMinor = add(yourShareMinor, minor);
		// Legacy settled flags match the outstanding-balance cards. Gross spending stays intact.
		if (split.isSettled) {
			hasLegacySettledShares = true;
			continue;
		}
		if (e.paidBy === userId && split.userId !== userId) event(e.day, minor);
		if (split.userId === userId && e.paidBy !== userId) event(e.day, -minor);
	}
	for (const payment of ledger.settlements) {
		const minor = money(payment.amount);
		if (payment.fromUserId === userId) event(reportDay(payment.settledAt), minor);
		if (payment.toUserId === userId) event(reportDay(payment.settledAt), -minor);
	}
	let openingBalanceMinor = 0;
	const entries = [...daily].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	for (const [day, delta] of entries) if (start && day < start) openingBalanceMinor = add(openingBalanceMinor, delta);
	const rangeStart = start ?? firstDay;
	const openingDay = shiftDay(rangeStart, -1);
	const balanceOverTime = [{ date: openingDay, balanceMinor: openingBalanceMinor }];
	let outstandingMinor = openingBalanceMinor;
	for (const [day, delta] of entries) {
		if (day < rangeStart) continue;
		outstandingMinor = add(outstandingMinor, delta);
		balanceOverTime.push({ date: day, balanceMinor: outstandingMinor });
	}
	if (balanceOverTime.at(-1)!.date !== lastDay) balanceOverTime.push({ date: lastDay, balanceMinor: outstandingMinor });
	return {
		summary: { totalSpentMinor, youPaidMinor, yourShareMinor },
		byCategory: [...categories]
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([category, amountMinor]) => ({ category, amountMinor })),
		byMember: [...members.values()].sort((a, b) => b.amountMinor - a.amountMinor || (a.userId < b.userId ? -1 : 1)),
		balanceOverTime,
		range: { start: rangeStart, openingDay, end: lastDay, timeZone: REPORT_TIME_ZONE, hasFutureEntries },
		openingBalanceMinor,
		outstandingMinor,
		hasLegacySettledShares,
	};
}
export type GroupAnalytics = ReturnType<typeof reduceAnalytics>;
