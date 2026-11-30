import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from "bun:test";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, sql } from "drizzle-orm";
import * as appSchema from "@/db/schema/app";
import * as authSchema from "@/db/schema/auth";
import type { AddExpenseInput } from "@/lib/actions/expenses";
import { calculateSplits } from "@/lib/ledger/splits";
import { createHash } from "node:crypto";
import legacyReceipts from "../fixtures/receipts-v0.json";
import type { Principal } from "@/lib/server/principal";
import type { LedgerCommandV1 } from "@/lib/contracts/ledger-v1";

// Never fall back to DATABASE_URL or the app's .env.local connection.
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl)
	throw new Error("Set TEST_DATABASE_URL to a dedicated local Postgres database ending in _test (see README).");
const target = new URL(testUrl);
if (!["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) || !target.pathname.endsWith("_test")) {
	throw new Error("Action tests require a local Postgres TEST_DATABASE_URL with a database name ending in _test.");
}

const schemaName = `split_test_${crypto.randomUUID().replaceAll("-", "")}`;
const client = postgres(testUrl, {
	prepare: false,
	max: 5,
	connection: { search_path: schemaName },
	onnotice: () => {},
});
const db = drizzle(client, { schema: { ...appSchema, ...authSchema } });
let currentUserId: string | null = "alice";
const updateTag = mock((_tag: string) => {});

// Only framework/session boundaries are replaced. All queries and writes use real Postgres.
mock.module("@/db", () => ({ db }));
mock.module("@/auth", () => ({ auth: async () => (currentUserId ? { user: { id: currentUserId } } : null) }));
mock.module("next/cache", () => ({ updateTag, cacheTag: () => {} }));
mock.module("server-only", () => ({}));

const { addExpense } = await import("@/lib/actions/expenses");
const { settleUp } = await import("@/lib/actions/settlements");
const { addExpenseForPrincipal, settleUpForPrincipal } = await import("@/lib/server/ledger-service");
const { executeLedgerCommandV1 } = await import("@/lib/server/ledger-command-v1");
const notificationActions = await import("@/lib/actions/notifications");
const { sendReminder, markRead, markAllRead } = notificationActions;
const { acceptInvite } = await import("@/lib/actions/invite");
const { createGroup, getGroupAnalyticsAction } = await import("@/lib/actions/groups");
const { getExpenseHistoryAction } = await import("@/lib/actions/history");
const { getGroupAnalytics, getGroups, getGroupHome } = await import("@/lib/cache/groups");
const { users } = authSchema;
const { groups, groupMembers, expenses, expenseSplits, settlements, notifications, mutationReceipts } = appSchema;
const { replayMutation } = await import("@/lib/actions/replay");
const groupId = "10000000-0000-4000-8000-000000000001";
const otherGroupId = "10000000-0000-4000-8000-000000000002";

function expense(overrides: Partial<AddExpenseInput> = {}): AddExpenseInput {
	return {
		ownerId: currentUserId ?? "alice",
		mutationId: crypto.randomUUID(),
		groupId,
		amount: "100.00",
		description: "Dinner",
		category: "food",
		splitType: "equal",
		expenseDate: new Date("2026-11-23T12:00:00Z"),
		paidBy: "alice",
		splits: [{ userId: "alice" }, { userId: "bob" }],
		...overrides,
	};
}

function payment(overrides = {}) {
	return {
		ownerId: currentUserId ?? "alice",
		mutationId: crypto.randomUUID(),
		groupId,
		fromUserId: "alice",
		toUserId: "bob",
		amount: "10.00",
		...overrides,
	};
}

async function expectNoWrites() {
	for (const table of [expenses, expenseSplits, settlements, notifications]) {
		expect(await db.select({ id: table.id }).from(table)).toHaveLength(0);
	}
	expect(await db.select().from(mutationReceipts)).toHaveLength(0);
	expect(updateTag).not.toHaveBeenCalled();
}

async function seedDebt() {
	// Bob owes Alice 100.00; Carol has no bilateral debt with Alice.
	await addExpense(expense({ splits: [{ userId: "bob" }] }));
	updateTag.mockClear();
}

beforeAll(async () => {
	await client.unsafe(`CREATE SCHEMA "${schemaName}"`);
	const journal = JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8")) as {
		entries: { tag: string }[];
	};
	for (const entry of journal.entries) {
		const migration = await readFile(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url), "utf8");
		await client.unsafe(migration.replaceAll('"public".', `"${schemaName}".`));
	}
	await client.unsafe(`CREATE FUNCTION reject_test_write() RETURNS trigger LANGUAGE plpgsql AS $$
		BEGIN RAISE EXCEPTION 'injected write failure'; END;
	$$`);
});

afterAll(async () => {
	try {
		await client.unsafe(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
	} finally {
		await client.end();
	}
});

async function withRejectedInsert(
	table: "expense_splits" | "group_members" | "notifications" | "mutation_receipts",
	check: () => Promise<void>,
) {
	await client.unsafe(
		`CREATE TRIGGER reject_test_insert BEFORE INSERT ON "${table}" FOR EACH ROW EXECUTE FUNCTION reject_test_write()`,
	);
	try {
		await check();
	} finally {
		await client.unsafe(`DROP TRIGGER reject_test_insert ON "${table}"`);
	}
}

describe("allocation persistence and atomic writes", () => {
	test.each([
		{
			amount: "0.03",
			splitType: "equal",
			splits: ["alice", "bob", "carol", "dave", "eve"].map((userId) => ({ userId })),
		},
		{
			amount: "0.05",
			splitType: "percentage",
			splits: [
				{ userId: "bob", percentage: "50" },
				{ userId: "alice", percentage: "50" },
			],
		},
		{
			amount: "99999999.99",
			splitType: "percentage",
			splits: [
				{ userId: "alice", percentage: "33.33" },
				{ userId: "bob", percentage: "66.67" },
			],
		},
	] satisfies Partial<AddExpenseInput>[])(
		"persists the same conserved shares shown in the preview: %j",
		async (input) => {
			await db.insert(users).values([{ id: "dave" }, { id: "eve" }]);
			await db.insert(groupMembers).values([
				{ groupId, userId: "dave" },
				{ groupId, userId: "eve" },
			]);
			const draft = expense(input);
			const preview = calculateSplits(draft);
			if (!preview.ok) throw new Error(preview.message);
			const created = await addExpense(draft);
			const saved = await db
				.select({ userId: expenseSplits.userId, amount: expenseSplits.owedAmount })
				.from(expenseSplits)
				.where(eq(expenseSplits.expenseId, created.id));
			expect(Object.fromEntries(saved.map((s) => [s.userId, s.amount]))).toEqual(
				Object.fromEntries(preview.shares.map((s) => [s.userId, s.amount])),
			);
			const [totals] = await db
				.select({
					allocated: sql<string>`sum(${expenseSplits.owedAmount})`,
					negative: sql<number>`count(*) filter (where ${expenseSplits.owedAmount} < 0)::int`,
				})
				.from(expenseSplits);
			expect(totals).toEqual({ allocated: created.amount, negative: 0 });
		},
	);

	test("a split insertion failure rolls the expense back and does not invalidate caches", async () => {
		await withRejectedInsert("expense_splits", async () => {
			await expect(addExpense(expense())).rejects.toThrow();
			await expectNoWrites();
		});
		await addExpense(expense());
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(expenseSplits)).toHaveLength(2);
	});

	test("creating a group commits its owner membership with it", async () => {
		const created = await createGroup({ name: "New group", accentColor: "#6366f1" });
		expect(
			await db
				.select({ userId: groupMembers.userId, role: groupMembers.role })
				.from(groupMembers)
				.where(eq(groupMembers.groupId, created.id)),
		).toEqual([{ userId: "alice", role: "owner" }]);
	});

	test("owner insertion failure leaves no orphan group or cache invalidation", async () => {
		await withRejectedInsert("group_members", async () => {
			await expect(createGroup({ name: "Should roll back", accentColor: "#6366f1" })).rejects.toThrow();
			expect(await db.select().from(groups)).toHaveLength(2);
			expect(await db.select().from(groupMembers)).toHaveLength(4);
			expect(updateTag).not.toHaveBeenCalled();
		});
	});

	test("concurrent invite acceptance creates one membership and one set of notifications", async () => {
		currentUserId = "outsider";
		const joined = await Promise.all(Array.from({ length: 8 }, () => acceptInvite("friends-invite")));
		expect(joined.every((g) => g.id === groupId)).toBe(true);
		expect(
			await db
				.select()
				.from(groupMembers)
				.where(sql`${groupMembers.groupId} = ${groupId} and ${groupMembers.userId} = 'outsider'`),
		).toHaveLength(1);
		expect(await db.select().from(notifications)).toHaveLength(3);
		expect(updateTag.mock.calls).toHaveLength(3);
	});

	test("notification failure rolls the invite membership back and retry succeeds once", async () => {
		currentUserId = "outsider";
		await withRejectedInsert("notifications", async () => {
			await expect(acceptInvite("friends-invite")).rejects.toThrow();
			expect(await db.select().from(groupMembers)).toHaveLength(4);
			expect(await db.select().from(notifications)).toHaveLength(0);
			expect(updateTag).not.toHaveBeenCalled();
		});
		await acceptInvite("friends-invite");
		await acceptInvite("friends-invite");
		expect(await db.select().from(groupMembers)).toHaveLength(5);
		expect(await db.select().from(notifications)).toHaveLength(3);
	});

	test("the database rejects a duplicate membership independently of action code", async () => {
		await expect(db.insert(groupMembers).values({ groupId, userId: "alice" }).execute()).rejects.toThrow();
		expect(await db.select().from(groupMembers)).toHaveLength(4);
	});

	test("the historical audit is read-only and the migration refuses duplicates without deleting data", async () => {
		const legacySchema = `split_legacy_${crypto.randomUUID().replaceAll("-", "")}`;
		const legacy = postgres(target.href, {
			prepare: false,
			max: 1,
			connection: { search_path: legacySchema },
			onnotice: () => {},
		});
		try {
			await legacy.unsafe(`CREATE SCHEMA "${legacySchema}"`);
			const initial = await readFile(new URL("../drizzle/0000_mighty_skrulls.sql", import.meta.url), "utf8");
			await legacy.unsafe(initial.replaceAll('"public".', `"${legacySchema}".`));
			await legacy`insert into users(id) values ('a'), ('b')`;
			await legacy`insert into groups(id,name,"createdBy","inviteToken") values ('legacy-group','Legacy','a','token')`;
			await legacy`insert into group_members(id,"groupId","userId",role) values ('keep-owner','legacy-group','a','owner'),('duplicate-member','legacy-group','a','member')`;
			await legacy`insert into expenses(id,"groupId","paidBy",amount,description) values ('legacy-drift','legacy-group','a',0.05,'Historical rounding'),('legacy-negative','legacy-group','a',0.03,'Historical negative')`;
			await legacy`insert into expense_splits(id,"expenseId","userId","owedAmount") values ('s1','legacy-drift','a',0.03),('s2','legacy-drift','b',0.03),('s3','legacy-negative','a',-0.01),('s4','legacy-negative','b',0.04)`;
			const before = [...(await legacy`select * from expense_splits order by id`)];
			const audit = await readFile(new URL("../scripts/audit-ledger.sql", import.meta.url), "utf8");
			const report = JSON.stringify(await legacy.unsafe(audit).simple());
			expect(report).toContain('"membershipCount":"2"');
			expect(report).toContain("legacy-drift");
			expect(report).toContain("legacy-negative");
			expect([...(await legacy`select * from expense_splits order by id`)]).toEqual(before);
			const migration = await readFile(new URL("../drizzle/0001_unique_group_members.sql", import.meta.url), "utf8");
			const failure = await legacy.unsafe(migration).then(
				() => null,
				(error) => error,
			);
			expect(failure?.code).toBe("23505");
			expect(await legacy`select id from group_members`).toHaveLength(2);
			// Explicit fixture repair, preserving the owner; the migration never chooses this itself.
			await legacy`delete from group_members where id='duplicate-member'`;
			await legacy.unsafe(migration);
			expect((await legacy`select role from group_members`).map((row) => row.role)).toEqual(["owner"]);
			expect([...(await legacy`select * from expense_splits order by id`)]).toEqual(before);
		} finally {
			await legacy.unsafe(`DROP SCHEMA IF EXISTS "${legacySchema}" CASCADE`);
			await legacy.end();
		}
	});
});

beforeEach(async () => {
	await client.unsafe(
		'TRUNCATE "users", "groups", "group_members", "expenses", "expense_splits", "settlements", "notifications" CASCADE',
	);
	await db.insert(users).values(["alice", "bob", "carol", "outsider"].map((id) => ({ id, name: id })));
	await db.insert(groups).values([
		{ id: groupId, name: "Friends", createdBy: "alice", inviteToken: "friends-invite" },
		{ id: otherGroupId, name: "Other", createdBy: "outsider" },
	]);
	await db
		.insert(groupMembers)
		.values([
			...["alice", "bob", "carol"].map((userId) => ({ groupId, userId })),
			{ groupId: otherGroupId, userId: "outsider" },
		]);
	currentUserId = "alice";
	updateTag.mockClear();
});

describe("principal services and portable commands", () => {
	const principal = { userId: "alice" };
	const dependencies = { db };
	const portableExpense = (overrides = {}): LedgerCommandV1 => ({
		version: 1,
		kind: "add_expense",
		ownerId: "alice",
		mutationId: crypto.randomUUID(),
		groupId,
		currency: "INR",
		amountMinor: "1001",
		description: "Dinner",
		category: "food",
		paidBy: "alice",
		expenseDate: "2026-11-30T18:29:59.123Z",
		splitType: "equal",
		splits: [{ userId: "bob" }, { userId: "alice" }],
		...overrides,
	});

	test.each([null, { userId: "" }, { ownerId: "alice" }])(
		"malformed internal principal is rejected: %j",
		async (invalid) => {
			await expect(addExpenseForPrincipal(invalid as unknown as Principal, expense(), dependencies)).rejects.toThrow(
				"Unauthorized",
			);
			await expect(settleUpForPrincipal(invalid as unknown as Principal, payment(), dependencies)).rejects.toThrow(
				"Unauthorized",
			);
			await expectNoWrites();
		},
	);
	test("a trusted adapter supplies identity independently of the web session", async () => {
		currentUserId = null;
		const created = await addExpenseForPrincipal(principal, expense({ ownerId: "alice" }), dependencies);
		expect(created.paidBy).toBe("alice");
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
		expect(updateTag).not.toHaveBeenCalled();
	});
	test("an owner in the command cannot override the verified principal", async () => {
		await expect(executeLedgerCommandV1({ userId: "bob" }, portableExpense(), dependencies)).rejects.toMatchObject({
			code: "account",
		});
		await expectNoWrites();
	});
	test.each([
		{ userId: "outsider", changes: { ownerId: "outsider" } },
		{ userId: "alice", changes: { paidBy: "outsider" } },
		{ userId: "alice", changes: { splits: [{ userId: "outsider" }] } },
	])("command services enforce live group membership %j", async ({ userId, changes }) => {
		await expect(executeLedgerCommandV1({ userId }, portableExpense(changes), dependencies)).rejects.toThrow(
			"Not a member",
		);
		await expectNoWrites();
	});
	test("v1 and the web action share one receipt under concurrent retry", async () => {
		const command = portableExpense();
		const legacy = expense({
			mutationId: command.mutationId,
			amount: "10.01",
			splits: [{ userId: "bob" }, { userId: "alice" }],
			expenseDate: new Date("2026-11-30T18:29:59.123Z"),
		});
		const [web, portable] = await Promise.all([
			addExpense(legacy),
			executeLedgerCommandV1(principal, command, dependencies),
		]);
		expect(portable.acknowledgement).toEqual({ version: 1, status: "committed", kind: "add_expense", id: web.id });
		expect(portable.affectedGroupId).toBe(groupId);
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
		expect((await db.select().from(expenseSplits)).map((s) => [s.userId, s.owedAmount])).toEqual([
			["bob", "5.00"],
			["alice", "5.01"],
		]);
	});
	test("a removed member cannot retry an acknowledged v1 command", async () => {
		const command = portableExpense();
		await executeLedgerCommandV1(principal, command, dependencies);
		await db.delete(groupMembers).where(eq(groupMembers.userId, "alice"));
		await expect(executeLedgerCommandV1(principal, command, dependencies)).rejects.toThrow("Not a member");
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(updateTag).not.toHaveBeenCalled();
	});
	test("receipt failure gives no acknowledgement or partial v1 write", async () => {
		const command = portableExpense();
		await withRejectedInsert("mutation_receipts", async () => {
			await expect(executeLedgerCommandV1(principal, command, dependencies)).rejects.toThrow();
			await expectNoWrites();
		});
		expect((await executeLedgerCommandV1(principal, command, dependencies)).acknowledgement.status).toBe("committed");
	});
	test("v1 payment policy and retries match the web action", async () => {
		const command = {
			version: 1,
			kind: "settle_up",
			ownerId: "carol",
			mutationId: crypto.randomUUID(),
			groupId,
			currency: "INR",
			amountMinor: "1001",
			fromUserId: "alice",
			toUserId: "bob",
		};
		await expect(executeLedgerCommandV1({ userId: "carol" }, command, dependencies)).rejects.toThrow(
			"Only a payment participant",
		);
		await expectNoWrites();
		command.ownerId = "alice";
		const first = await executeLedgerCommandV1(principal, command, dependencies);
		const retry = await settleUp(payment({ mutationId: command.mutationId, amount: "10.01" }));
		expect(first.acknowledgement.id).toBe(retry.id);
		expect(await db.select().from(settlements)).toHaveLength(1);
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
	});
	test.each(legacyReceipts.receipts)(
		"frozen pre-extraction $kind receipts replay without rehashing history",
		async (fixture) => {
			expect(createHash("sha256").update(fixture.canonicalJson).digest("hex")).toBe(fixture.payloadHash);
			if (fixture.kind === "add_expense") {
				await db
					.insert(expenses)
					.values({
						id: fixture.entityId,
						groupId,
						paidBy: "alice",
						amount: "10.00",
						description: "Dinner",
						category: "food",
						splitType: "equal",
						expenseDate: new Date("2026-11-30T18:29:59.123Z"),
					});
				await db
					.insert(expenseSplits)
					.values(["bob", "alice"].map((userId) => ({ expenseId: fixture.entityId, userId, owedAmount: "5.00" })));
			} else {
				await db
					.insert(settlements)
					.values({ id: fixture.entityId, groupId, fromUserId: "alice", toUserId: "bob", amount: "10.00" });
			}
			const parsed = JSON.parse(fixture.canonicalJson);
			await db
				.insert(mutationReceipts)
				.values({
					ownerId: "alice",
					mutationId: parsed.mutationId,
					kind: fixture.kind as "add_expense" | "settle_up",
					entityId: fixture.entityId,
					payloadHash: fixture.payloadHash,
				});
			const original = await db.select().from(mutationReceipts);
			const execute = (input: unknown) =>
				fixture.kind === "add_expense"
					? addExpenseForPrincipal(principal, input, dependencies)
					: settleUpForPrincipal(principal, input, dependencies);
			expect((await execute(fixture.input)).id).toBe(fixture.entityId);
			expect(await replayMutation({ type: fixture.kind, payload: fixture.input })).toEqual({
				status: "synced",
				id: fixture.entityId,
			});
			await expect(execute({ ...fixture.input, amount: "10.00" })).rejects.toMatchObject({ code: "conflict" });
			expect(await db.select().from(mutationReceipts)).toEqual(original);
			expect(await db.select().from(fixture.kind === "add_expense" ? expenses : settlements)).toHaveLength(1);
			if (fixture.kind === "add_expense") expect(await db.select().from(expenseSplits)).toHaveLength(2);
		},
	);
});

describe("durable mutation receipts", () => {
	test("receipt insertion failure rolls back the ledger and the same ID remains retryable", async () => {
		const input = expense();
		await withRejectedInsert("mutation_receipts", async () => {
			await expect(addExpense(input)).rejects.toThrow();
			await expectNoWrites();
		});
		await addExpense(input);
		expect(await db.select().from(expenses)).toHaveLength(1);
	});
	test("a different account cannot replay a payment even when it is the recipient", async () => {
		const input = payment();
		currentUserId = "bob";
		expect(await replayMutation({ type: "settle_up", payload: input })).toEqual({
			status: "blocked",
			reason: "account",
		});
		await expectNoWrites();
	});
	test("a race with changed content commits exactly one version", async () => {
		const input = expense();
		const results = await Promise.allSettled([addExpense(input), addExpense({ ...input, amount: "101" })]);
		expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
		expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
	});
	test("receipt uniqueness is enforced by Postgres independently of the lock", async () => {
		await addExpense(expense());
		const [receipt] = await db.select().from(mutationReceipts);
		await expect(db.insert(mutationReceipts).values(receipt).execute()).rejects.toThrow();
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
	});
	test("a lost expense response can be replayed without a second ledger entry", async () => {
		const input = expense();
		const first = await addExpense(input);
		const retried = await addExpense({ ...input, expenseDate: new Date(input.expenseDate.toISOString()) });
		expect(retried.id).toBe(first.id);
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(expenseSplits)).toHaveLength(2);
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
	});
	test("concurrent expense replays commit one receipt and one set of shares", async () => {
		const input = expense();
		const results = await Promise.all(Array.from({ length: 8 }, () => addExpense(input)));
		expect(new Set(results.map((row) => row.id)).size).toBe(1);
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
	});
	test("settlement retries and concurrent tabs record one payment", async () => {
		const input = payment();
		const results = await Promise.all(Array.from({ length: 8 }, () => settleUp(input)));
		expect(new Set(results.map((row) => row.id)).size).toBe(1);
		expect(await db.select().from(settlements)).toHaveLength(1);
		expect((await settleUp(input)).id).toBe(results[0].id);
	});
	test("changed content or kind cannot reuse a committed request ID", async () => {
		const input = expense();
		await addExpense(input);
		expect(await replayMutation({ type: "add_expense", payload: { ...input, amount: "101" } })).toEqual({
			status: "blocked",
			reason: "conflict",
		});
		expect(await replayMutation({ type: "settle_up", payload: payment({ mutationId: input.mutationId }) })).toEqual({
			status: "blocked",
			reason: "conflict",
		});
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(settlements)).toHaveLength(0);
	});
	test("another signed-in group member cannot replay the original account's work", async () => {
		const input = expense();
		currentUserId = "bob";
		expect(await replayMutation({ type: "add_expense", payload: input })).toEqual({
			status: "blocked",
			reason: "account",
		});
		await expectNoWrites();
	});
	test("the same UUID is independent for different owners", async () => {
		const input = expense();
		await addExpense(input);
		currentUserId = "bob";
		await addExpense({ ...input, ownerId: "bob" });
		expect(await db.select().from(expenses)).toHaveLength(2);
		expect(await db.select().from(mutationReceipts)).toHaveLength(2);
	});
	test("expired sessions and removed memberships pause or reject replay", async () => {
		const input = expense();
		await addExpense(input);
		currentUserId = null;
		expect(await replayMutation({ type: "add_expense", payload: input })).toEqual({
			status: "blocked",
			reason: "session",
		});
		currentUserId = "alice";
		await db.delete(groupMembers).where(eq(groupMembers.userId, "alice"));
		expect(await replayMutation({ type: "add_expense", payload: input })).toEqual({
			status: "blocked",
			reason: "membership",
		});
		expect(await db.select().from(expenses)).toHaveLength(1);
	});
	test("failed ledger writes leave no receipt and the same ID can succeed on retry", async () => {
		const input = expense();
		await withRejectedInsert("expense_splits", async () => {
			await expect(addExpense(input)).rejects.toThrow();
			expect(await db.select().from(mutationReceipts)).toHaveLength(0);
		});
		await addExpense(input);
		expect(await db.select().from(expenses)).toHaveLength(1);
		expect(await db.select().from(mutationReceipts)).toHaveLength(1);
	});
	test("old unowned payloads and invalid IDs cannot create entries", async () => {
		const { ownerId, mutationId, ...old } = expense();
		expect(await replayMutation({ type: "add_expense", payload: old })).toEqual({
			status: "blocked",
			reason: "invalid",
		});
		expect(await replayMutation({ type: "add_expense", payload: { ...old, ownerId, mutationId: "bad" } })).toEqual({
			status: "blocked",
			reason: "invalid",
		});
		await expectNoWrites();
	});
});

describe("expense action authorization and validation", () => {
	test("anonymous requests cannot create expenses", async () => {
		currentUserId = null;
		await expect(addExpense(expense())).rejects.toThrow("Unauthorized");
		await expectNoWrites();
	});

	test("outsiders cannot record expenses for a group", async () => {
		currentUserId = "outsider";
		await expect(addExpense(expense())).rejects.toThrow("Not a member");
		await expectNoWrites();
	});

	test.each([
		{ paidBy: "outsider" },
		{ splits: [{ userId: "alice" }, { userId: "outsider" }] },
		{ paidBy: "missing-user" },
		{ groupId: otherGroupId },
	] satisfies Partial<AddExpenseInput>[])(
		"rejects a payer, participant, or group outside the caller's memberships: %j",
		async (input) => {
			await expect(addExpense(expense(input))).rejects.toThrow("Not a member");
			await expectNoWrites();
		},
	);

	test.each([
		{ amount: "0" },
		{ amount: "-1.00" },
		{ amount: "100000000.00" },
		{ amount: "0.001" },
		{ amount: "NaN" },
		{ amount: "1e2" },
		{ description: "   " },
		{ expenseDate: new Date("invalid") },
		{ splits: [] },
		{ splits: [{ userId: "alice" }, { userId: "alice" }] },
		{ splitType: "exact", splits: [{ userId: "alice", amount: "99.99" }] },
		{ splitType: "exact", splits: [{ userId: "alice", amount: "100.01" }] },
		{ splitType: "exact", splits: [{ userId: "alice" }] },
		{
			splitType: "exact",
			splits: [
				{ userId: "alice", amount: "-1" },
				{ userId: "bob", amount: "101" },
			],
		},
		{ splitType: "percentage", splits: [{ userId: "alice", percentage: "99.99" }] },
		{ splitType: "percentage", splits: [{ userId: "alice", percentage: "100.01" }] },
		{ splitType: "percentage", splits: [{ userId: "alice" }] },
		{
			splitType: "percentage",
			splits: [
				{ userId: "alice", percentage: "-1" },
				{ userId: "bob", percentage: "101" },
			],
		},
	] satisfies Partial<AddExpenseInput>[])("rejects invalid direct input before writing: %j", async (input) => {
		await expect(addExpense(expense(input))).rejects.toThrow();
		await expectNoWrites();
	});

	test("rejects more than 100 participants before writing", async () => {
		await expect(
			addExpense(expense({ splits: Array.from({ length: 101 }, (_, i) => ({ userId: `member-${i}` })) })),
		).rejects.toThrow();
		await expectNoWrites();
	});

	test("accepts 100 distinct group members at the supported limit", async () => {
		const ids = Array.from({ length: 100 }, (_, i) => `member-${i}`);
		await db.insert(users).values(ids.map((id) => ({ id })));
		await db.insert(groupMembers).values(ids.map((userId) => ({ groupId, userId })));
		await addExpense(expense({ splits: ids.map((userId) => ({ userId })) }));
		expect(await db.select().from(expenseSplits)).toHaveLength(100);
	});

	test("a member can record another member's expense without being in the split", async () => {
		currentUserId = "carol";
		const created = await addExpense(expense({ paidBy: "bob", splits: [{ userId: "alice" }] }));
		expect(created.paidBy).toBe("bob");
		expect(
			await db.select({ userId: expenseSplits.userId, amount: expenseSplits.owedAmount }).from(expenseSplits),
		).toEqual([{ userId: "alice", amount: "100.00" }]);
		expect(updateTag.mock.calls).toEqual([[`group-${groupId}`], ["groups"]]);
	});

	test.each([
		{
			splitType: "exact",
			amount: "0.30",
			splits: [
				{ userId: "alice", amount: "0.10" },
				{ userId: "bob", amount: "0.20" },
			],
		},
		{
			splitType: "percentage",
			splits: [
				{ userId: "alice", percentage: "33.33" },
				{ userId: "bob", percentage: "66.67" },
			],
		},
		{ splitType: "exact", splits: [{ userId: "alice", amount: "100" }, { userId: "bob" }] },
		{ splitType: "percentage", splits: [{ userId: "alice", percentage: "100" }, { userId: "bob" }] },
		{ amount: "99999999.99", splits: [{ userId: "alice" }] },
	] satisfies Partial<AddExpenseInput>[])(
		"accepts exact totals and existing zero-share semantics: %j",
		async (input) => {
			const created = await addExpense(expense(input));
			expect((await db.select().from(expenses))[0].id).toBe(created.id);
			expect(await db.select().from(expenseSplits)).toHaveLength(input.splits!.length);
		},
	);
});

describe("settlement action policy", () => {
	test("anonymous callers cannot settle up", async () => {
		currentUserId = null;
		await expect(settleUp(payment())).rejects.toThrow("Unauthorized");
		await expectNoWrites();
	});

	test("an unrelated group member cannot record a payment between others", async () => {
		currentUserId = "carol";
		await expect(settleUp(payment())).rejects.toThrow("Only a payment participant");
		await expectNoWrites();
	});

	test("an outsider cannot record payments between group members", async () => {
		currentUserId = "outsider";
		await expect(settleUp(payment())).rejects.toThrow();
		await expectNoWrites();
	});

	test.each([
		{ fromUserId: "outsider" },
		{ toUserId: "outsider" },
		{ toUserId: "missing-user" },
		{ groupId: otherGroupId },
		{ toUserId: "alice" },
		{ amount: "0.00" },
		{ amount: "-1" },
		{ amount: "100000000.00" },
		{ amount: "1.001" },
	])("rejects invalid participant or amount input: %j", async (input) => {
		await expect(settleUp(payment(input))).rejects.toThrow();
		await expectNoWrites();
	});

	test.each(["alice", "bob"])("%s may record a payment they sent or received", async (userId) => {
		currentUserId = userId;
		await settleUp(payment());
		expect(
			await db
				.select({ from: settlements.fromUserId, to: settlements.toUserId, amount: settlements.amount })
				.from(settlements),
		).toEqual([{ from: "alice", to: "bob", amount: "10.00" }]);
	});

	test("partial and overpayments remain supported", async () => {
		await seedDebt();
		currentUserId = "bob";
		await settleUp(payment({ fromUserId: "bob", toUserId: "alice", amount: "25" }));
		await settleUp(payment({ fromUserId: "bob", toUserId: "alice", amount: "100" }));
		expect(await db.select().from(settlements)).toHaveLength(2);
	});
});

describe("notification action boundaries and reminders", () => {
	test("the internal member-joined writer is not exported as an action", () => {
		expect("createMemberJoinedNotifications" in notificationActions).toBe(false);
	});

	test("anonymous callers cannot send reminders", async () => {
		currentUserId = null;
		await expect(sendReminder(groupId, "bob")).rejects.toThrow("Unauthorized");
		await expectNoWrites();
	});

	test("outsiders cannot remind a group member", async () => {
		currentUserId = "outsider";
		await expect(sendReminder(groupId, "bob")).rejects.toThrow("Not a member");
		await expectNoWrites();
	});

	test.each([
		[groupId, "outsider"],
		[groupId, "alice"],
		["invalid", "bob"],
	])("rejects nonmember/self/invalid requests: %s %s", async (id, recipientId) => {
		await expect(sendReminder(id, recipientId)).rejects.toThrow();
		await expectNoWrites();
	});

	test("there must be a positive bilateral debt, not just a group balance", async () => {
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "no_debt" });
		await seedDebt();
		expect(await sendReminder(groupId, "carol")).toEqual({ status: "no_debt" });
		currentUserId = "bob";
		expect(await sendReminder(groupId, "alice")).toEqual({ status: "no_debt" });
		expect(await db.select().from(notifications)).toHaveLength(0);
	});

	test("a member can remind a debtor and cannot repeat within 24 hours", async () => {
		await seedDebt();
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "sent" });
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "cooldown" });
		expect(
			await db
				.select({ userId: notifications.userId, sender: notifications.relatedUserId, type: notifications.type })
				.from(notifications),
		).toEqual([{ userId: "bob", sender: "alice", type: "reminder" }]);
		expect(updateTag.mock.calls).toEqual([["notifications"]]);
	});

	test("the cooldown survives marking a reminder as read", async () => {
		await seedDebt();
		await sendReminder(groupId, "bob");
		await db.update(notifications).set({ isRead: true });
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "cooldown" });
	});

	test("an older reminder permits another reminder", async () => {
		await seedDebt();
		await sendReminder(groupId, "bob");
		await db.update(notifications).set({ createdAt: sql`clock_timestamp() - interval '25 hours'` });
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "sent" });
		expect(await db.select().from(notifications)).toHaveLength(2);
	});

	test("parallel requests insert just one reminder", async () => {
		await seedDebt();
		const results = await Promise.all(Array.from({ length: 8 }, () => sendReminder(groupId, "bob")));
		expect(results.filter((result) => result.status === "sent")).toHaveLength(1);
		expect(results.filter((result) => result.status === "cooldown")).toHaveLength(7);
		expect(await db.select().from(notifications)).toHaveLength(1);
	});

	test("settlements and reverse expenses change reminder eligibility immediately", async () => {
		await seedDebt();
		await addExpense(expense({ paidBy: "bob", amount: "20", splits: [{ userId: "alice" }] }));
		await settleUp(payment({ fromUserId: "bob", toUserId: "alice", amount: "80" }));
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "no_debt" });
		await settleUp(payment({ fromUserId: "alice", toUserId: "bob", amount: "0.01" }));
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "sent" });
	});

	test("a debt in another group does not authorize a reminder here", async () => {
		await db.insert(groupMembers).values([
			{ groupId: otherGroupId, userId: "alice" },
			{ groupId: otherGroupId, userId: "bob" },
		]);
		await addExpense(expense({ groupId: otherGroupId, splits: [{ userId: "bob" }] }));
		expect(await sendReminder(groupId, "bob")).toEqual({ status: "no_debt" });
	});

	test("removed recipients cannot receive reminders even with historical debt", async () => {
		await seedDebt();
		await db.delete(groupMembers).where(eq(groupMembers.userId, "bob"));
		await expect(sendReminder(groupId, "bob")).rejects.toThrow("Not a member");
		expect(await db.select().from(notifications)).toHaveLength(0);
	});

	test("accepting an invite still notifies the other members through the internal helper", async () => {
		currentUserId = "outsider";
		await acceptInvite("friends-invite");
		const rows = await db.select().from(notifications);
		expect(rows.map((row) => row.userId).sort()).toEqual(["alice", "bob", "carol"]);
		expect(rows.every((row) => row.type === "member_joined" && row.relatedUserId === "outsider")).toBe(true);
	});

	test("read actions cannot mark someone else's notifications read", async () => {
		await seedDebt();
		await sendReminder(groupId, "bob");
		const [row] = await db.select().from(notifications);
		await markRead(row.id);
		await markAllRead();
		expect((await db.select().from(notifications))[0].isRead).toBe(false);
		currentUserId = "bob";
		await markRead(row.id);
		expect((await db.select().from(notifications))[0].isRead).toBe(true);
	});
});

describe("analytics reads and explicit date instants", () => {
	test("period opening, payment-only activity, dashboard and group cards reconcile", async () => {
		await addExpense(expense({ expenseDate: new Date("2026-10-01T12:00:00Z"), splits: [{ userId: "bob" }] }));
		await settleUp(payment({ fromUserId: "bob", toUserId: "alice", amount: "40.01" }));
		const data = await getGroupAnalytics(groupId, "alice", "week", "2026-11-30");
		expect(data.openingBalanceMinor).toBe(10000);
		expect(data.summary.totalSpentMinor).toBe(0);
		expect(data.outstandingMinor).toBe(5999);
		expect(Math.round((await getGroups("alice")).find((g) => g.id === groupId)!.balance * 100)).toBe(
			data.outstandingMinor,
		);
		expect(Math.round((await getGroupHome(groupId, "alice")).balances.reduce((sum, b) => sum + b.net, 0) * 100)).toBe(
			data.outstandingMinor,
		);
		await settleUp(payment({ fromUserId: "bob", toUserId: "alice", amount: "59.99" }));
		expect((await getGroupAnalyticsAction(groupId, "week")).outstandingMinor).toBe(0);
		expect((await getGroupHome(groupId, "alice")).balances).toEqual([]);
	});
	test("scoped analytics retain actual shares, settlements and former payer history", async () => {
		await addExpense(expense({ paidBy: "carol", splits: [{ userId: "alice" }] }));
		await db.delete(groupMembers).where(eq(groupMembers.userId, "carol"));
		const data = await getGroupAnalyticsAction(groupId, "all");
		expect(data.summary.yourShareMinor).toBe(10000);
		expect(data.byMember).toEqual([{ userId: "carol", name: "carol", amountMinor: 10000 }]);
		expect(data.outstandingMinor).toBe(-10000);
	});
	test("unauthenticated, outsider and removed members cannot retrieve analytics", async () => {
		await seedDebt();
		currentUserId = null;
		await expect(getGroupAnalyticsAction(groupId, "all")).rejects.toThrow("Unauthorized");
		currentUserId = "outsider";
		await expect(getGroupAnalyticsAction(groupId, "all")).rejects.toThrow("Not a member");
		currentUserId = "bob";
		expect((await getGroupAnalyticsAction(groupId, "all")).outstandingMinor).toBe(-10000);
		await db.delete(groupMembers).where(eq(groupMembers.userId, "bob"));
		await expect(getGroupAnalyticsAction(groupId, "all")).rejects.toThrow("Not a member");
	});
	test.each(["invalid", "constructor", "", null, []])("rejects invalid direct period %j", async (value) => {
		await expect(getGroupAnalyticsAction(groupId, value as never)).rejects.toThrow("Invalid reporting period");
	});
	test.each([
		"2026-11-30T12:00:00",
		"2026-02-30T12:00:00Z",
		"not a date",
		new Date(NaN),
		new Date("+010000-01-01T00:00:00Z"),
	])("rejects ambiguous or invalid expense instant %j", async (value) => {
		await expect(addExpense(expense({ expenseDate: value as Date }))).rejects.toThrow();
		await expectNoWrites();
	});
	test("an explicit offset and an equivalent Date persist the same instant", async () => {
		const a = await addExpense(expense({ expenseDate: "2026-12-01T01:30:01+05:30" as unknown as Date }));
		const b = await addExpense(expense({ expenseDate: new Date("2026-11-30T20:00:01Z") }));
		expect(a.expenseDate.toISOString()).toBe("2026-11-30T20:00:01.000Z");
		expect(b.expenseDate).toEqual(a.expenseDate);
	});
	test("concurrent writes cannot produce a mixed expense/share analytics snapshot", async () => {
		const writes = Array.from({ length: 8 }, () => addExpense(expense()));
		const reads = Array.from({ length: 8 }, () => getGroupAnalytics(groupId, "alice", "all", "2026-11-30"));
		const [, results] = await Promise.all([Promise.all(writes), Promise.all(reads)]);
		for (const data of results) {
			expect(data.summary.totalSpentMinor).toBe(data.summary.yourShareMinor * 2);
			expect(data.outstandingMinor).toBe(data.summary.yourShareMinor);
		}
		expect((await getGroupAnalyticsAction(groupId, "all")).summary.totalSpentMinor).toBe(80000);
	});
});

test("crossed expenses and a payment settle exactly without phantom zero-value balance cards", async () => {
	await addExpense(expense({ amount: "1.10", splits: [{ userId: "bob" }] }));
	await addExpense(expense({ amount: "0.80", paidBy: "bob", splits: [{ userId: "alice" }] }));
	await settleUp(payment({ fromUserId: "bob", toUserId: "alice", amount: "0.30" }));
	expect((await getGroupAnalyticsAction(groupId, "all")).outstandingMinor).toBe(0);
	expect((await getGroups("alice")).find((g) => g.id === groupId)!.balance).toBe(0);
	expect((await getGroupHome(groupId, "alice")).balances).toEqual([]);
});

test("card totals can exceed the bound on an individual expense without losing paise", async () => {
	for (let i = 0; i < 2; i++) await addExpense(expense({ amount: "99999999.99", splits: [{ userId: "bob" }] }));
	expect((await getGroups("alice")).find((g) => g.id === groupId)!.balance.toFixed(2)).toBe("199999999.98");
	expect((await getGroupHome(groupId, "alice")).balances[0].net.toFixed(2)).toBe("199999999.98");
	expect((await getGroupAnalyticsAction(groupId, "all")).outstandingMinor).toBe(19999999998);
});

describe("bounded expense history", () => {
	async function seedHistory(count = 125) {
		const rows = Array.from({ length: count }, (_, i) => ({
			id: `history-${String(i).padStart(4, "0")}`,
			groupId,
			paidBy: "alice",
			amount: "10.01",
			description: `Dinner ${i}`,
			category: "food" as const,
			expenseDate: new Date("2026-11-30T12:00:00Z"),
		}));
		await db.insert(expenses).values(rows);
		await db
			.insert(expenseSplits)
			.values(rows.map((r) => ({ expenseId: r.id, userId: "alice", owedAmount: r.amount })));
	}
	test.each(["newest", "oldest", "highest", "lowest"])(
		"stable %s keyset pages include every tied row once and support previous",
		async (sort) => {
			await seedHistory();
			const a = await getExpenseHistoryAction(groupId, { sort });
			expect(a.rows).toHaveLength(50);
			expect(a.total).toBe(125);
			expect(a.previous).toBeNull();
			const b = await getExpenseHistoryAction(groupId, { sort, cursor: a.next });
			const c = await getExpenseHistoryAction(groupId, { sort, cursor: b.next });
			expect(b.rows).toHaveLength(50);
			expect(c.rows).toHaveLength(25);
			expect(c.next).toBeNull();
			const ids = [...a.rows, ...b.rows, ...c.rows].map((r) => r.id);
			const expected = Array.from({ length: 125 }, (_, i) => `history-${String(i).padStart(4, "0")}`);
			if (sort === "newest" || sort === "highest") expected.reverse();
			expect(ids).toEqual(expected);
			expect(new Set(ids).size).toBe(125);
			expect((await getExpenseHistoryAction(groupId, { sort, cursor: b.previous })).rows.map((r) => r.id)).toEqual(
				a.rows.map((r) => r.id),
			);
		},
	);
	test("date cursors preserve PostgreSQL microseconds", async () => {
		await seedHistory(60);
		for (let i = 0; i < 60; i++)
			await client`update expenses set "expenseDate"=${`2026-11-30 12:00:00.123${String(i).padStart(3, "0")}`}::timestamp where id=${`history-${String(i).padStart(4, "0")}`}`;
		const a = await getExpenseHistoryAction(groupId, {});
		const b = await getExpenseHistoryAction(groupId, { cursor: a.next });
		expect(a.rows).toHaveLength(50);
		expect(b.rows).toHaveLength(10);
		expect(new Set([...a.rows, ...b.rows].map((r) => r.id)).size).toBe(60);
	});
	test("new rows inserted ahead of a cursor cannot duplicate or skip older rows", async () => {
		await seedHistory(60);
		const a = await getExpenseHistoryAction(groupId, {});
		await addExpense(expense({ description: "New after page one", expenseDate: new Date("2026-12-01T12:00:00Z") }));
		const b = await getExpenseHistoryAction(groupId, { cursor: a.next });
		expect(b.rows).toHaveLength(10);
		expect(b.total).toBe(61);
		expect(new Set([...a.rows, ...b.rows].map((r) => r.id)).size).toBe(60);
	});
	test("combined literal text, payer, category, amount and Kolkata-day filters are scoped", async () => {
		await addExpense(
			expense({
				description: "Save 100%_\\ today",
				amount: "10.01",
				expenseDate: new Date("2026-11-30T18:29:59.999Z"),
			}),
		);
		await addExpense(
			expense({ description: "Save 100XX today", amount: "10.02", expenseDate: new Date("2026-11-30T18:30:00Z") }),
		);
		const r = await getExpenseHistoryAction(groupId, {
			q: "100%_\\",
			category: "food",
			payer: "alice",
			from: "2026-11-30",
			to: "2026-11-30",
			min: "10.01",
			max: "10.01",
		});
		expect(r.total).toBe(1);
		expect(r.rows[0].amount).toBe("10.01");
		expect((await getExpenseHistoryAction(groupId, { from: "2026-12-01", to: "2026-12-01" })).total).toBe(1);
		expect((await getExpenseHistoryAction(groupId, { q: "' OR 1=1 --" })).total).toBe(0);
		currentUserId = "outsider";
		await addExpense(
			expense({
				groupId: otherGroupId,
				paidBy: "outsider",
				splits: [{ userId: "outsider" }],
				description: "Save 100%_\\ today",
			}),
		);
		currentUserId = "alice";
		expect((await getExpenseHistoryAction(groupId, { q: "Save" })).total).toBe(2);
	});
	test("cursors are rejected after filter/sort/account/group changes and cannot authorize access", async () => {
		await seedHistory(60);
		const a = await getExpenseHistoryAction(groupId, {});
		await expect(getExpenseHistoryAction(groupId, { q: "Dinner", cursor: a.next })).rejects.toThrow("page link");
		await expect(getExpenseHistoryAction(groupId, { sort: "oldest", cursor: a.next })).rejects.toThrow("page link");
		await expect(getExpenseHistoryAction(groupId, { cursor: "malformed" })).rejects.toThrow("page link");
		currentUserId = "bob";
		await expect(getExpenseHistoryAction(groupId, { cursor: a.next })).rejects.toThrow("page link");
		currentUserId = "outsider";
		await expect(getExpenseHistoryAction(groupId, { cursor: a.next })).rejects.toThrow("Not a member");
		currentUserId = null;
		await expect(getExpenseHistoryAction(groupId, {})).rejects.toThrow("Unauthorized");
	});
	test("removed members cannot read a previously loaded page; former payers stay searchable", async () => {
		await addExpense(expense({ paidBy: "carol", description: "Former payer" }));
		await db.delete(groupMembers).where(eq(groupMembers.userId, "carol"));
		const page = await getExpenseHistoryAction(groupId, { payer: "carol" });
		expect(page.total).toBe(1);
		expect(page.payers).toContainEqual({ id: "carol", name: "carol" });
		currentUserId = "carol";
		await expect(getExpenseHistoryAction(groupId, {})).rejects.toThrow("Not a member");
	});
	test.each([
		{ q: ["a", "b"] },
		{ category: "bogus" },
		{ from: "2026-02-30" },
		{ min: "2", max: "1" },
		{ sort: "random" },
	])("direct action validates filters %j", async (filters) => {
		await expect(getExpenseHistoryAction(groupId, filters)).rejects.toThrow();
	});
});
