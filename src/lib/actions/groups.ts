"use server";

import { db } from "@/db";
import { groups, groupMembers } from "@/db/schema/app";
import { auth } from "@/auth";
import { type InsertGroup, insertGroupSchema } from "@/db/validators";
import { getGroupAnalytics, getGroupHome, getGroupMembers, getGroups, getGroupTransactions } from "../cache/groups";
import { updateTag } from "next/cache";
import { PERIODS, type Period } from "@/lib/ledger/analytics";
import { reportDay } from "@/lib/dates";
import { requireGroupMembers } from "@/lib/server/group-access";

export async function getUserGroupsAction() {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	return getGroups(session.user.id);
}

export async function getGroupHomeAction(groupId: string) {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	return getGroupHome(groupId, session.user.id);
}

export async function getGroupMembersAction(groupId: string) {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	return getGroupMembers(groupId, session.user.id);
}

export async function getGroupTransactionsAction(groupId: string) {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	return getGroupTransactions(groupId, session.user.id);
}

export async function createGroup(input: InsertGroup) {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	const userId = session.user.id;

	const parsed = insertGroupSchema.safeParse(input);
	if (!parsed.success) throw new Error(parsed.error.message);

	const group = await db.transaction(async (tx) => {
		const [created] = await tx
			.insert(groups)
			.values({ ...parsed.data, createdBy: userId })
			.returning();
		await tx.insert(groupMembers).values({ groupId: created.id, userId, role: "owner" });
		return created;
	});

	updateTag("groups");
	return group;
}

export async function getGroupAnalyticsAction(groupId: string, period: Period) {
	const session = await auth();
	if (!session?.user?.id) throw new Error("Unauthorized");
	if (!PERIODS.includes(period)) throw new Error("Invalid reporting period");
	await requireGroupMembers(groupId, [session.user.id]);
	return getGroupAnalytics(groupId, session.user.id, period, reportDay(new Date()));
}
