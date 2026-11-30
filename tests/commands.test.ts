import { expect, test } from "bun:test";
import { adaptLedgerCommandV1, type LedgerCommandV1 } from "@/lib/contracts/ledger-v1";

const expense = {
	version: 1,
	kind: "add_expense",
	ownerId: "alice",
	mutationId: "90000000-0000-4000-8000-000000000001",
	groupId: "10000000-0000-4000-8000-000000000001",
	currency: "INR",
	amountMinor: "1001",
	description: " Dinner ",
	category: "food",
	paidBy: "alice",
	expenseDate: "2026-11-30T18:29:59.123Z",
	splitType: "equal",
	splits: [{ userId: "bob" }, { userId: "alice" }],
} satisfies LedgerCommandV1;

test("v1 maps exact paise and millisecond dates into the existing domain command", () => {
	const command = adaptLedgerCommandV1(expense);
	if (command.type !== "add_expense") throw new Error("Expected expense");
	expect(command.payload.amount).toBe("10.01");
	expect(command.payload.description).toBe("Dinner");
	expect(command.payload.expenseDate.toISOString()).toBe(expense.expenseDate);
	expect(command.payload.splits).toEqual(expense.splits);
});
test("percentage basis points and exact zero shares keep their meaning", () => {
	const percentage = adaptLedgerCommandV1({
		...expense,
		splitType: "percentage",
		splits: [
			{ userId: "bob", basisPoints: 3333 },
			{ userId: "alice", basisPoints: 6667 },
		],
	});
	expect("splits" in percentage.payload && percentage.payload.splits).toEqual([
		{ userId: "bob", percentage: "33.33" },
		{ userId: "alice", percentage: "66.67" },
	]);
	const exact = adaptLedgerCommandV1({
		...expense,
		splitType: "exact",
		splits: [
			{ userId: "bob", amountMinor: "0" },
			{ userId: "alice", amountMinor: "1001" },
		],
	});
	expect("splits" in exact.payload && exact.payload.splits).toEqual([
		{ userId: "bob", amount: "0.00" },
		{ userId: "alice", amount: "10.01" },
	]);
});
test("v1 supports the maximum bounded amount without binary decimal rounding", () => {
	expect(adaptLedgerCommandV1({ ...expense, amountMinor: "9999999999" }).payload.amount).toBe("99999999.99");
});
test.each([
	{ version: 2 },
	{ kind: "delete_expense" },
	{ currency: "USD" },
	{ amountMinor: 1001 },
	{ amountMinor: "01001" },
	{ amountMinor: "1.01" },
	{ amountMinor: "-1" },
	{ amountMinor: "0" },
	{ amountMinor: "10000000000" },
	{ extra: "rejected" },
	{ ownerId: "" },
	{ mutationId: "invalid" },
	{ expenseDate: "2026-11-30T18:29:59Z" },
	{ expenseDate: "2026-11-30T18:29:59.123000Z" },
	{ expenseDate: "2026-11-30T23:59:59.123+05:30" },
	{ expenseDate: "2026-02-30T12:00:00.000Z" },
	{ expenseDate: "0999-01-01T12:00:00.000Z" },
	{ splits: [{ userId: "alice", amountMinor: "1001" }] },
	{ splits: [{ userId: "alice" }, { userId: "alice" }] },
	{ splitType: "percentage", splits: [{ userId: "alice", basisPoints: 9999 }] },
	{ splitType: "percentage", splits: [{ userId: "alice", basisPoints: 10000.1 }] },
	{ splitType: "exact", splits: [{ userId: "alice", amountMinor: "1000" }] },
])("v1 rejects ambiguous, unsupported or invalid commands %j", (overrides) => {
	expect(() => adaptLedgerCommandV1({ ...expense, ...overrides })).toThrow();
});

test("payment note omission remains different from an explicit empty note", () => {
	const payment = {
		version: 1,
		kind: "settle_up",
		ownerId: "bob",
		mutationId: expense.mutationId,
		groupId: expense.groupId,
		currency: "INR",
		amountMinor: "1",
		fromUserId: "bob",
		toUserId: "alice",
	};
	expect(adaptLedgerCommandV1(payment).payload).not.toHaveProperty("note");
	expect(adaptLedgerCommandV1({ ...payment, note: "" }).payload).toHaveProperty("note", "");
	expect(() => adaptLedgerCommandV1({ ...payment, toUserId: "bob" })).toThrow();
});
