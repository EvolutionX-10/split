"use server";
import { z } from "zod";
import { auth } from "@/auth";
import { historyFiltersSchema } from "@/lib/history/filters";
import { requireGroupMembers } from "@/lib/server/group-access";
import { readExpenseHistory } from "@/lib/server/expense-history";

export async function getExpenseHistoryAction(groupId: string, input: unknown = {}) {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	z.string().uuid().parse(groupId);
	const filters = historyFiltersSchema.parse(input);
	await requireGroupMembers(groupId, [session.user.id]);
	return readExpenseHistory(groupId, session.user.id, filters);
}
