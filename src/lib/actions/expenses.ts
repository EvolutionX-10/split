"use server";

import { db } from "@/db";
import { updateTag } from "next/cache";
import type { z } from "zod";
import type { addExpenseInputSchema } from "@/lib/validation/ledger";
import { addExpenseForPrincipal } from "@/lib/server/ledger-service";
import { requireWebPrincipal } from "@/lib/server/web-principal";

export type AddExpenseInput = z.infer<typeof addExpenseInputSchema>;

export async function addExpense(input: AddExpenseInput) {
	const principal = await requireWebPrincipal();
	const expense = await addExpenseForPrincipal(principal, input, { db });
	updateTag(`group-${expense.groupId}`);
	updateTag("groups");
	return expense;
}
