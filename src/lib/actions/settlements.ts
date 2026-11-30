"use server";

import { db } from "@/db";
import { updateTag } from "next/cache";
import type { z } from "zod";
import type { settleUpInputSchema } from "@/lib/validation/ledger";
import { settleUpForPrincipal } from "@/lib/server/ledger-service";
import { requireWebPrincipal } from "@/lib/server/web-principal";

export type SettleUpInput = z.infer<typeof settleUpInputSchema>;

export async function settleUp(input: SettleUpInput) {
	const principal = await requireWebPrincipal();
	const { id, groupId } = await settleUpForPrincipal(principal, input, { db });
	updateTag(`group-${groupId}`);
	updateTag("groups");
	return { id };
}
