import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { expenses, groupMembers } from "@/db/schema/app";
import { users } from "@/db/schema/auth";
import { REPORT_TIME_ZONE } from "@/lib/dates";
import { HISTORY_PAGE_SIZE, historyQuery, type HistoryFilters } from "@/lib/history/filters";

const cursorSchema = z.object({
	version: z.literal(1),
	direction: z.enum(["next", "previous"]),
	value: z.string().max(40),
	id: z.string().min(1).max(255),
	scope: z.string().regex(/^[a-f0-9]{64}$/),
});
const literalPattern = (query: string) => `%${query.replace(/[\\%_]/g, "\\$&")}%`;
export async function readExpenseHistory(groupId: string, userId: string, filters: HistoryFilters) {
	const amountSort = filters.sort === "highest" || filters.sort === "lowest";
	const ascending = filters.sort === "oldest" || filters.sort === "lowest";
	const scope = createHash("sha256")
		.update(JSON.stringify([groupId, userId, historyQuery(filters)]))
		.digest("hex");
	let cursor: z.infer<typeof cursorSchema> | undefined;
	if (filters.cursor) {
		try {
			cursor = cursorSchema.parse(JSON.parse(Buffer.from(filters.cursor, "base64url").toString("utf8")));
			if (cursor.scope !== scope) throw new Error();
			if (amountSort) {
				if (!/^\d{1,8}\.\d{2}$/.test(cursor.value)) throw new Error();
			} else {
				if (!/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{6}$/.test(cursor.value)) throw new Error();
				const date = new Date(cursor.value + "Z");
				if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== cursor.value.slice(0, 10))
					throw new Error();
			}
		} catch {
			throw new Error("This page link is invalid for these filters. Return to the first page.");
		}
	}
	const predicates: SQL[] = [eq(expenses.groupId, groupId)];
	if (filters.q) predicates.push(sql`${expenses.description} ilike ${literalPattern(filters.q)}`);
	if (filters.category) predicates.push(eq(expenses.category, filters.category));
	if (filters.payer) predicates.push(eq(expenses.paidBy, filters.payer));
	if (filters.min) predicates.push(sql`${expenses.amount} >= ${filters.min}::numeric`);
	if (filters.max) predicates.push(sql`${expenses.amount} <= ${filters.max}::numeric`);
	if (filters.from)
		predicates.push(
			sql`${expenses.expenseDate} >= ((${filters.from}::date::timestamp at time zone ${REPORT_TIME_ZONE}) at time zone 'UTC')`,
		);
	if (filters.to)
		predicates.push(
			sql`${expenses.expenseDate} < (((${filters.to}::date + 1)::timestamp at time zone ${REPORT_TIME_ZONE}) at time zone 'UTC')`,
		);
	const base = and(...predicates);
	const column = amountSort ? expenses.amount : expenses.expenseDate;
	const reverse = cursor?.direction === "previous";
	const scanAscending = reverse ? !ascending : ascending;
	const order = scanAscending ? asc : desc;
	let pageBoundary: SQL | undefined;
	if (cursor) {
		const value = amountSort ? sql`${cursor.value}::numeric` : sql`${cursor.value}::timestamp`;
		const operator = scanAscending ? sql`>` : sql`<`;
		pageBoundary = sql`(${column}, ${expenses.id}) ${operator} (${value}, ${cursor.id})`;
	}
	// A cursor is only a position, never authorization. Recheck inside the read snapshot too.
	return db.transaction(
		async (tx) => {
			const [member] = await tx
				.select({ id: groupMembers.id })
				.from(groupMembers)
				.where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
			if (!member) throw new Error("Not a member");
			const [rows, counts, payers] = await Promise.all([
				tx
					.select({
						id: expenses.id,
						description: expenses.description,
						amount: expenses.amount,
						category: expenses.category,
						expenseDate: expenses.expenseDate,
						paidById: expenses.paidBy,
						// PostgreSQL timestamps can contain microseconds that JS Date cannot represent.
						position: amountSort
							? sql<string>`${expenses.amount}::text`
							: sql<string>`to_char(${expenses.expenseDate}, 'YYYY-MM-DD"T"HH24:MI:SS.US')`,
					})
					.from(expenses)
					.where(and(base, pageBoundary))
					.orderBy(order(column), order(expenses.id))
					.limit(HISTORY_PAGE_SIZE + 1),
				tx
					.select({ total: sql<number>`count(*)::int` })
					.from(expenses)
					.where(base),
				tx
					.selectDistinct({ id: users.id, name: users.name, image: users.image })
					.from(expenses)
					.innerJoin(users, eq(expenses.paidBy, users.id))
					.where(eq(expenses.groupId, groupId))
					.orderBy(asc(users.name), asc(users.id)),
			]);
			const payerMap = new Map(payers.map((payer) => [payer.id, payer]));
			const extra = rows.length > HISTORY_PAGE_SIZE;
			const page = rows.slice(0, HISTORY_PAGE_SIZE);
			if (reverse) page.reverse();
			const encode = (row: (typeof rows)[number], direction: "next" | "previous") =>
				Buffer.from(JSON.stringify({ version: 1, direction, value: row.position, id: row.id, scope })).toString(
					"base64url",
				);
			const hasNext = reverse ? !!page.length : extra;
			const hasPrevious = reverse ? extra : !!cursor && !!page.length;
			return {
				rows: page.map(({ position, ...row }) => ({
					...row,
					paidByName: payerMap.get(row.paidById)?.name ?? null,
					paidByImage: payerMap.get(row.paidById)?.image ?? null,
				})),
				total: counts[0].total,
				payers: payers.map(({ id, name }) => ({ id, name })),
				next: hasNext ? encode(page.at(-1)!, "next") : null,
				previous: hasPrevious ? encode(page[0], "previous") : null,
			};
		},
		{ isolationLevel: "repeatable read", accessMode: "read only" },
	);
}
export type ExpenseHistoryPage = Awaited<ReturnType<typeof readExpenseHistory>>;
