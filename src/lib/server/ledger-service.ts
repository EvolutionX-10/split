import "server-only";
import type { db as database } from "@/db";
import { expenses, expenseSplits, settlements } from "@/db/schema/app";
import { addExpenseInputSchema, settleUpInputSchema } from "@/lib/validation/ledger";
import { requireGroupMembers } from "@/lib/server/group-access";
import { calculateSplits } from "@/lib/ledger/splits";
import { formatMoney, parseMoney } from "@/lib/ledger/money";
import { eq } from "drizzle-orm";
import { applyOnce, MutationError } from "@/lib/server/idempotency";
import { requirePrincipal, type Principal } from "@/lib/server/principal";

export type LedgerDependencies = { db: typeof database };

// Only trusted server adapters supply principals. Commands never establish identity.
export async function addExpenseForPrincipal(principal: Principal, input: unknown, { db }: LedgerDependencies) {
	const userId = requirePrincipal(principal).userId;
	const parsed = addExpenseInputSchema.safeParse(input);
	if (!parsed.success) throw new Error(parsed.error.message);
	if (parsed.data.ownerId !== userId)
		throw new MutationError("account", "Sign in to the account that saved this change");

	const { groupId, amount, description, category, splitType, expenseDate, paidBy, splits } = parsed.data;

	const allocation = calculateSplits(parsed.data);
	if (!allocation.ok) throw new Error(allocation.message);
	const expense = await db.transaction(async (tx) => {
		// Any group member may record another member's expense; check before either write.
		await requireGroupMembers(groupId, [userId, paidBy, ...splits.map((split) => split.userId)], tx);
		const entityId = await applyOnce(tx, userId, parsed.data.mutationId, "add_expense", parsed.data, async () => {
			const [created] = await tx
				.insert(expenses)
				.values({
					groupId,
					paidBy,
					amount: formatMoney(parseMoney(amount)!),
					category,
					description,
					splitType,
					expenseDate,
				})
				.returning();
			await tx.insert(expenseSplits).values(
				allocation.shares.map((share, index) => ({
					expenseId: created.id,
					userId: share.userId,
					owedAmount: share.amount,
					percentage: splitType === "percentage" ? (splits[index].percentage ?? "0") : null,
				})),
			);
			return created.id;
		});
		const [saved] = await tx.select().from(expenses).where(eq(expenses.id, entityId));
		if (!saved) throw new Error("Saved expense is unavailable");
		return saved;
	});

	return expense;
}

export async function settleUpForPrincipal(principal: Principal, input: unknown, { db }: LedgerDependencies) {
	const userId = requirePrincipal(principal).userId;
	const parsed = settleUpInputSchema.safeParse(input);
	if (!parsed.success) throw new Error(parsed.error.message);
	if (parsed.data.ownerId !== userId)
		throw new MutationError("account", "Sign in to the account that saved this change");

	const { groupId, fromUserId, toUserId, amount, note } = parsed.data;

	// A participant may record either an outgoing payment or money they received.
	if (userId !== fromUserId && userId !== toUserId) throw new Error("Only a payment participant can record it");
	const id = await db.transaction(async (tx) => {
		await requireGroupMembers(groupId, [userId, fromUserId, toUserId], tx);
		return applyOnce(tx, userId, parsed.data.mutationId, "settle_up", parsed.data, async () => {
			const [created] = await tx
				.insert(settlements)
				.values({
					groupId,
					fromUserId,
					toUserId,
					amount,
					note: note ?? null,
				})
				.returning({ id: settlements.id });
			return created.id;
		});
	});

	return { id, groupId };
}
