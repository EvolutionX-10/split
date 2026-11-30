import { z } from "zod";
import { formatMoney } from "@/lib/ledger/money";
import { addExpenseInputSchema, settleUpInputSchema, userIdSchema } from "@/lib/validation/ledger";

// Draft command contract; no public HTTP/token boundary is enabled by this module.
const minor = z.string().regex(/^(0|[1-9]\d{0,9})$/);
const positiveMinor = z.string().regex(/^[1-9]\d{0,9}$/);
const common = {
	version: z.literal(1),
	ownerId: userIdSchema,
	mutationId: z.string().uuid(),
	groupId: z.string().uuid(),
	currency: z.literal("INR"),
	amountMinor: positiveMinor,
};
const expense = {
	...common,
	kind: z.literal("add_expense"),
	description: z.string().min(1).max(200),
	category: addExpenseInputSchema.shape.category,
	paidBy: userIdSchema,
	// An exact, round-tripping UTC millisecond instant. Offsets are legacy input only.
	expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
};
const equal = z.strictObject({
	...expense,
	splitType: z.literal("equal"),
	splits: z
		.array(z.strictObject({ userId: userIdSchema }))
		.min(1)
		.max(100),
});
const percentage = z.strictObject({
	...expense,
	splitType: z.literal("percentage"),
	splits: z
		.array(z.strictObject({ userId: userIdSchema, basisPoints: z.number().int().min(0).max(10_000) }))
		.min(1)
		.max(100),
});
const exact = z.strictObject({
	...expense,
	splitType: z.literal("exact"),
	splits: z
		.array(z.strictObject({ userId: userIdSchema, amountMinor: minor }))
		.min(1)
		.max(100),
});
const payment = z.strictObject({
	...common,
	kind: z.literal("settle_up"),
	fromUserId: userIdSchema,
	toUserId: userIdSchema,
	note: z.string().max(200).optional(),
});
export const ledgerCommandV1Schema = z.union([equal, percentage, exact, payment]);
export type LedgerCommandV1 = z.infer<typeof ledgerCommandV1Schema>;

// Validate both the wire shape and existing domain invariants before dispatch.
// Keep the legacy schemas/hash normalization untouched for already-saved web intents.
export function adaptLedgerCommandV1(input: unknown) {
	const command = ledgerCommandV1Schema.parse(input);
	const shared = {
		ownerId: command.ownerId,
		mutationId: command.mutationId,
		groupId: command.groupId,
		amount: formatMoney(Number(command.amountMinor)),
	};
	if (command.kind === "settle_up") {
		return {
			type: "settle_up" as const,
			payload: settleUpInputSchema.parse({
				...shared,
				fromUserId: command.fromUserId,
				toUserId: command.toUserId,
				...(command.note === undefined ? {} : { note: command.note }),
			}),
		};
	}
	const date = new Date(command.expenseDate);
	if (!Number.isFinite(date.getTime()) || date.toISOString() !== command.expenseDate)
		throw new Error("Use a valid UTC instant with exactly three fractional digits");
	const splits = command.splits.map((split) => ({
		userId: split.userId,
		...("amountMinor" in split ? { amount: formatMoney(Number(split.amountMinor)) } : {}),
		...("basisPoints" in split ? { percentage: formatMoney(split.basisPoints) } : {}),
	}));
	return {
		type: "add_expense" as const,
		payload: addExpenseInputSchema.parse({
			...shared,
			description: command.description,
			category: command.category,
			paidBy: command.paidBy,
			expenseDate: date,
			splitType: command.splitType,
			splits,
		}),
	};
}
