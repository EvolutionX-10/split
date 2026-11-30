import { afterEach, beforeEach, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import postgres from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { accounts } from "@/db/schema/auth";
import { users, sessions } from "@/db/schema/auth";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { drizzle } from "drizzle-orm/postgres-js";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error("Identity tests require an explicit local TEST_DATABASE_URL ending in _test");
let target: URL;
try {
	target = new URL(testUrl);
} catch {
	throw new Error("Identity tests require a valid local PostgreSQL test URI");
}
if (
	!["postgres:", "postgresql:"].includes(target.protocol) ||
	!["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
	!/^\/[a-zA-Z0-9_]+_test$/.test(target.pathname) ||
	target.search ||
	target.hash
)
	throw new Error("Identity tests refuse remote, non-test or URI-override connections");

const migration = await readFile(new URL("../drizzle/0004_unique_provider_accounts.sql", import.meta.url), "utf8");
const audit = await readFile(new URL("../scripts/audit-identities.sql", import.meta.url), "utf8");
const journal = JSON.parse(await readFile(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8")) as {
	entries: { idx: number; tag: string }[];
};
let client: ReturnType<typeof postgres>;
let schema: string;
const groupId = "40000000-0000-4000-8000-000000000001";
const connect = () =>
	postgres(testUrl, { max: 1, prepare: false, connection: { search_path: schema }, onnotice: () => {} });

beforeEach(async () => {
	schema = "identity_test_" + crypto.randomUUID().replaceAll("-", "");
	client = connect();
	await client.unsafe(`CREATE SCHEMA "${schema}"`);
	for (const entry of journal.entries.filter((entry) => entry.idx <= 3)) {
		const sql = await readFile(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url), "utf8");
		await client.unsafe(sql.replaceAll('"public".', `"${schema}".`));
	}
	await client`INSERT INTO users(id,email,"emailVerified") VALUES ('alice','alice@example.test',now()),('bob','bob@example.test',null)`;
	await client`INSERT INTO accounts("userId",type,provider,"providerAccountId",access_token) VALUES
		('alice','oauth','google','subject-alice','AUDIT_TOKEN_SENTINEL'),('bob','oauth','google','subject-bob','OTHER_TOKEN_SENTINEL')`;
	await client`INSERT INTO sessions("sessionToken","userId",expires) VALUES ('SESSION_SENTINEL','alice',now()+interval '1 hour')`;
	await client`INSERT INTO groups(id,name,"createdBy","inviteToken") VALUES (${groupId},'Identity fixture','alice','test-invite')`;
	await client`INSERT INTO group_members(id,"groupId","userId") VALUES ('member-alice',${groupId},'alice'),('member-bob',${groupId},'bob')`;
	await client`INSERT INTO expenses(id,"groupId","paidBy",amount,description) VALUES ('expense',${groupId},'alice',10,'Synthetic')`;
	await client`INSERT INTO expense_splits(id,"expenseId","userId","owedAmount") VALUES ('share-alice','expense','alice',5),('share-bob','expense','bob',5)`;
	await client`INSERT INTO settlements(id,"groupId","fromUserId","toUserId",amount) VALUES ('payment',${groupId},'bob','alice',2)`;
	await client`INSERT INTO mutation_receipts("ownerId","mutationId",kind,"entityId","payloadHash") VALUES ('alice','50000000-0000-4000-8000-000000000001','add_expense','expense',${"0".repeat(64)})`;
});
afterEach(async () => {
	if (!client) return;
	try {
		await client.unsafe("ROLLBACK");
		await client.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
	} finally {
		await client.end();
	}
});
async function fingerprint() {
	const data = [];
	for (const table of [
		"users",
		"accounts",
		"sessions",
		"groups",
		"group_members",
		"expenses",
		"expense_splits",
		"settlements",
		"mutation_receipts",
	])
		// Database JSON avoids client-specific timestamp parsers changing the fingerprint.
		data.push(
			(await client.unsafe(`SELECT to_jsonb(t) AS record FROM ${table} t`))
				.map((row) => JSON.stringify(row.record))
				.sort(),
		);
	return createHash("sha256").update(JSON.stringify(data)).digest("hex");
}
async function report() {
	const results = await client.unsafe(audit).simple();
	const rows = results.flatMap((result) => [...result]);
	return rows.find((row) => row.identity_audit)?.identity_audit as {
		readOnlySnapshot: boolean;
		accountsRelation: string;
		usersRelation: string;
		summary: Record<string, number>;
		identityColumns: { name: string; nullable: boolean }[];
		constraints: { name: string; type: string; columns: string[]; validated: boolean; references: string | null }[];
		uniqueIndexes: {
			name: string;
			primary: boolean;
			valid: boolean;
			partial: boolean;
			keyColumnCount: number;
			includedColumnCount: number;
			columns: string[];
		}[];
	};
}
const primaryKeys = async () => (await report()).constraints.filter((c) => c.type === "p");

test("Drizzle exposes the provider pair as an actual primary-key builder", () => {
	const keys = getTableConfig(accounts).primaryKeys;
	expect(keys).toHaveLength(1);
	expect(keys[0].columns.map((column) => column.name)).toEqual(["provider", "providerAccountId"]);
});
test("clean migration adds the exact identity key without rewriting existing records", async () => {
	const before = await fingerprint();
	expect(await primaryKeys()).toHaveLength(0);
	await client.unsafe(migration);
	expect(await primaryKeys()).toEqual([
		{
			name: "accounts_provider_providerAccountId_pk",
			type: "p",
			columns: ["provider", "providerAccountId"],
			validated: true,
			references: null,
		},
	]);
	expect(await fingerprint()).toBe(before);
});
test.each(["alice", "bob"])(
	"duplicate binding owned by %s stops migration without choosing a survivor",
	async (owner) => {
		await client`INSERT INTO accounts("userId",type,provider,"providerAccountId",access_token) VALUES (${owner},'oauth','google','subject-alice','DUPLICATE_TOKEN_SENTINEL')`;
		const before = await fingerprint();
		await expect(client.unsafe(migration).execute()).rejects.toMatchObject({ code: "23505" });
		expect(await fingerprint()).toBe(before);
		expect(await primaryKeys()).toHaveLength(0);
	},
);
test("a clean audit does not authorize a later conflicting account write", async () => {
	expect((await report()).summary.duplicateBindingGroups).toBe(0);
	await client`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES ('bob','oauth','google','subject-alice')`;
	const before = await fingerprint();
	await expect(client.unsafe(migration).execute()).rejects.toMatchObject({ code: "23505" });
	expect(await fingerprint()).toBe(before);
});
test("current key rejects relinking a subject, but permits separate providers and subjects", async () => {
	await client.unsafe(migration);
	for (const owner of ["alice", "bob"])
		await expect(
			client`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES (${owner},'oauth','google','subject-alice')`.execute(),
		).rejects.toMatchObject({ code: "23505" });
	await client`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES ('bob','oauth','apple','subject-alice'),('alice','oauth','google','another-subject')`;
	expect(Number((await client`SELECT count(*) FROM accounts`)[0].count)).toBe(4);
	await expect(
		client`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES ('missing','oauth','google','missing-subject')`.execute(),
	).rejects.toMatchObject({ code: "23503" });
});
test("installed Auth.js adapter preserves account lookup and database sessions after migration", async () => {
	const before = await fingerprint();
	await client.unsafe(migration);
	const adapter = DrizzleAdapter(drizzle(client), {
		accountsTable: accounts,
		usersTable: users,
		sessionsTable: sessions,
	});
	expect((await adapter.getUserByAccount!({ provider: "google", providerAccountId: "subject-alice" }))?.id).toBe(
		"alice",
	);
	expect((await adapter.getSessionAndUser!("SESSION_SENTINEL"))?.user.id).toBe("alice");
	await adapter.linkAccount!({ userId: "alice", type: "oauth", provider: "apple", providerAccountId: "subject-alice" });
	await expect(
		adapter.linkAccount!({ userId: "bob", type: "oauth", provider: "google", providerAccountId: "subject-alice" }),
	).rejects.toThrow();
	await adapter.unlinkAccount!({ provider: "apple", providerAccountId: "subject-alice" });
	expect(await fingerprint()).toBe(before);
});
test("concurrent links for different users commit one owner for a provider subject", async () => {
	await client.unsafe(migration);
	const peers = [connect(), connect()];
	try {
		const attempts = await Promise.allSettled(
			peers.map(
				(peer, index) =>
					peer`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES (${index ? "bob" : "alice"},'oauth','google','racing-subject')`,
			),
		);
		expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
		expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(1);
		expect((attempts.find((result) => result.status === "rejected") as PromiseRejectedResult).reason.code).toBe(
			"23505",
		);
		expect(await client`SELECT "userId" FROM accounts WHERE "providerAccountId"='racing-subject'`).toHaveLength(1);
		expect(Number((await client`SELECT count(*) FROM users`)[0].count)).toBe(2);
	} finally {
		await Promise.all(peers.map((peer) => peer.end()));
	}
});
test("read-only audit counts same-user and cross-user ambiguity without exposing identity values", async () => {
	await client`INSERT INTO users(id,email,"emailVerified") VALUES ('null-contact',null,null),('blank-contact',' ',null),('case-collision','ALICE@example.test',now())`;
	await client`INSERT INTO accounts("userId",type,provider,"providerAccountId",access_token) VALUES
		('alice','oauth','google','subject-alice','THIRD_TOKEN_SENTINEL'),('bob','oauth','google','subject-alice','FOURTH_TOKEN_SENTINEL'),
		('bob','oauth','google','subject-bob','FIFTH_TOKEN_SENTINEL'),('alice','oauth','apple','subject-alice','SIXTH_TOKEN_SENTINEL')`;
	const before = await fingerprint();
	const result = await report();
	expect(result.readOnlySnapshot).toBe(true);
	expect(result.accountsRelation).toBe(schema + ".accounts");
	expect(result.usersRelation).toBe(schema + ".users");
	expect(result.summary).toEqual({
		users: 5,
		accounts: 6,
		duplicateBindingGroups: 2,
		extraBindingRows: 3,
		crossUserBindingGroups: 1,
		nullBindingKeyRows: 0,
		blankBindingKeyRows: 0,
		orphanAccountRows: 0,
		nullEmailUsers: 1,
		blankEmailUsers: 1,
		unverifiedContactUsers: 3,
		caseFoldedEmailCollisionGroups: 1,
	});
	const serialized = JSON.stringify(result);
	for (const value of ["alice@example.test", "subject-alice", "TOKEN_SENTINEL", "SESSION_SENTINEL", '"alice"'])
		expect(serialized).not.toContain(value);
	expect(await fingerprint()).toBe(before);
	expect((await client`SHOW transaction_read_only`)[0].transaction_read_only).toBe("off");
});
test("audit reports live equivalent primary keys and migration refuses to replace them", async () => {
	await client.unsafe(
		'ALTER TABLE accounts ADD CONSTRAINT manually_installed_key PRIMARY KEY (provider,"providerAccountId")',
	);
	const result = await report();
	expect(result.constraints.some((c) => c.type === "p" && c.name === "manually_installed_key")).toBe(true);
	const before = await fingerprint();
	await expect(client.unsafe(migration).execute()).rejects.toMatchObject({ code: "42P16" });
	expect(await fingerprint()).toBe(before);
});
test("audit distinguishes partial indexes and included columns from primary keys", async () => {
	await client.unsafe(
		`CREATE UNIQUE INDEX partial_binding ON accounts(provider,"providerAccountId") WHERE provider='google'`,
	);
	await client.unsafe(
		'CREATE UNIQUE INDEX covered_binding ON accounts(provider,"providerAccountId") INCLUDE ("userId")',
	);
	const result = await report();
	expect(result.constraints.filter((c) => c.type === "p")).toHaveLength(0);
	expect(result.uniqueIndexes.find((i) => i.name === "partial_binding")).toMatchObject({
		primary: false,
		partial: true,
		valid: true,
		keyColumnCount: 2,
	});
	expect(result.uniqueIndexes.find((i) => i.name === "covered_binding")).toMatchObject({
		primary: false,
		partial: false,
		includedColumnCount: 1,
		columns: ["provider", "providerAccountId"],
	});
});
test("nullability and orphan drift are reported, and failed PK creation leaves them untouched", async () => {
	await client.unsafe("ALTER TABLE accounts ALTER COLUMN provider DROP NOT NULL");
	await client.unsafe('ALTER TABLE accounts DROP CONSTRAINT "accounts_userId_users_id_fk"');
	await client`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES ('missing','oauth',null,' ')`;
	const before = await fingerprint();
	const result = await report();
	expect(result.summary).toMatchObject({ nullBindingKeyRows: 1, blankBindingKeyRows: 1, orphanAccountRows: 1 });
	expect(result.identityColumns.find((c) => c.name === "provider")?.nullable).toBe(true);
	await expect(client.unsafe(migration).execute()).rejects.toMatchObject({ code: "23502" });
	expect(await fingerprint()).toBe(before);
	expect((await report()).identityColumns.find((c) => c.name === "provider")?.nullable).toBe(true);
});
