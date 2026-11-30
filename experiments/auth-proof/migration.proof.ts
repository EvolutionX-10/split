import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { ProofHarness } from "./harness";

// A deliberately narrow import experiment, not a production migration utility.
async function importVerifiedGoogleUser(h: ProofHarness, userId: string) {
	const client = await h.pool.connect();
	try {
		await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
		const duplicate = await client.query(
			'SELECT 1 FROM accounts GROUP BY provider,"providerAccountId" HAVING count(*) > 1',
		);
		const emails = await client.query(
			"SELECT 1 FROM users WHERE email IS NOT NULL GROUP BY lower(email) HAVING count(*) > 1",
		);
		if (duplicate.rowCount || emails.rowCount) throw new Error("Ambiguous identity bindings require review");
		const {
			rows: [user],
		} = await client.query("SELECT * FROM users WHERE id=$1", [userId]);
		if (!user?.email || !user.emailVerified)
			throw new Error("A verified contact is required; quarantine this identity");
		const { rows: bindings } = await client.query("SELECT * FROM accounts WHERE \"userId\"=$1 AND provider='google'", [
			userId,
		]);
		if (!bindings.length) throw new Error("No Google identity to import");
		await client.query(
			'INSERT INTO "user" (id,name,email,"emailVerified","createdAt","updatedAt") VALUES ($1,$2,$3,true,now(),now())',
			[user.id, user.name ?? "Split member", user.email],
		);
		for (const binding of bindings)
			await client.query(
				'INSERT INTO account (id,"accountId","providerId","userId","createdAt","updatedAt") VALUES ($1,$2,\'google\',$3,now(),now())',
				[crypto.randomUUID(), binding.providerAccountId, user.id],
			);
		await client.query("COMMIT");
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	} finally {
		client.release();
	}
}
export async function ledgerFingerprint(h: ProofHarness) {
	const records = [];
	for (const table of ["groups", "group_members", "expenses", "expense_splits", "settlements", "mutation_receipts"]) {
		records.push((await h.pool.query(`SELECT * FROM ${table} ORDER BY 1`)).rows);
	}
	return createHash("sha256").update(JSON.stringify(records)).digest("hex");
}
export async function runMigrationProof(h: ProofHarness) {
	await h.pool.query(`INSERT INTO users(id,name,email,"emailVerified") VALUES
		('alice','Alice','alice@example.test',now()),('bob','Bob','bob@example.test',now()),('no-contact',null,null,null)`);
	await h.pool.query(`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES
		('alice','oauth','google','synthetic-google-alice'),('bob','oauth','google','synthetic-google-bob'),('no-contact','oauth','google','synthetic-google-no-contact')`);
	const fixtures = JSON.parse(await readFile(new URL("../../fixtures/receipts-v0.json", import.meta.url), "utf8"));
	const groupId = fixtures.receipts[0].input.groupId;
	await h.pool.query(
		"INSERT INTO groups(id,name,\"createdBy\",\"inviteToken\") VALUES ($1,'Synthetic ledger','alice','auth-proof-invite')",
		[groupId],
	);
	for (const id of ["alice", "bob"])
		await h.pool.query('INSERT INTO group_members(id,"groupId","userId") VALUES ($1,$2,$3)', [
			crypto.randomUUID(),
			groupId,
			id,
		]);
	for (const fixture of fixtures.receipts) {
		if (fixture.kind === "add_expense") {
			await h.pool.query(
				"INSERT INTO expenses(id,\"groupId\",\"paidBy\",amount,description,category,\"expenseDate\") VALUES ($1,$2,'alice',10,'Dinner','food','2026-11-30T18:29:59.123')",
				[fixture.entityId, groupId],
			);
			for (const user of ["alice", "bob"])
				await h.pool.query('INSERT INTO expense_splits(id,"expenseId","userId","owedAmount") VALUES ($1,$2,$3,5)', [
					crypto.randomUUID(),
					fixture.entityId,
					user,
				]);
		} else
			await h.pool.query(
				'INSERT INTO settlements(id,"groupId","fromUserId","toUserId",amount) VALUES ($1,$2,\'alice\',\'bob\',10)',
				[fixture.entityId, groupId],
			);
		await h.pool.query(
			'INSERT INTO mutation_receipts("ownerId","mutationId",kind,"entityId","payloadHash") VALUES (\'alice\',$1,$2,$3,$4)',
			[fixture.input.mutationId.toLowerCase(), fixture.kind, fixture.entityId, fixture.payloadHash],
		);
	}
	const before = await ledgerFingerprint(h);
	await h.check("migration refuses duplicate provider bindings atomically", async () => {
		await h.pool.query(
			`INSERT INTO accounts("userId",type,provider,"providerAccountId") VALUES ('bob','oauth','google','synthetic-google-alice')`,
		);
		await assert.rejects(importVerifiedGoogleUser(h, "alice"), /Ambiguous/);
		assert.equal(Number((await h.pool.query('SELECT count(*) FROM "user"')).rows[0].count), 0);
		await h.pool.query(`DELETE FROM accounts WHERE "userId"='bob' AND "providerAccountId"='synthetic-google-alice'`);
	});
	await h.check("migration refuses email-fold collisions and quarantines unknown contacts", async () => {
		await h.pool.query(`UPDATE users SET email='ALICE@example.test' WHERE id='bob'`);
		await assert.rejects(importVerifiedGoogleUser(h, "alice"), /Ambiguous/);
		await h.pool.query(`UPDATE users SET email='bob@example.test' WHERE id='bob'`);
		await assert.rejects(importVerifiedGoogleUser(h, "no-contact"), /verified contact/);
	});
	await h.check("partial identity import rolls back when a later account write fails", async () => {
		await h.pool.query(
			`CREATE FUNCTION reject_proof_account() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic import failure'; END $$`,
		);
		await h.pool.query(
			"CREATE TRIGGER reject_proof_account BEFORE INSERT ON account FOR EACH ROW EXECUTE FUNCTION reject_proof_account()",
		);
		try {
			await assert.rejects(importVerifiedGoogleUser(h, "alice"), /synthetic import failure/);
			assert.equal(Number((await h.pool.query('SELECT count(*) FROM "user"')).rows[0].count), 0);
			assert.equal(await ledgerFingerprint(h), before);
		} finally {
			await h.pool.query("DROP TRIGGER reject_proof_account ON account");
			await h.pool.query("DROP FUNCTION reject_proof_account()");
		}
	});
	await h.check("verified synthetic Google identities import without changing ledger IDs or receipts", async () => {
		await importVerifiedGoogleUser(h, "alice");
		await importVerifiedGoogleUser(h, "bob");
		assert.deepEqual((await h.pool.query('SELECT id FROM "user" ORDER BY id')).rows, [{ id: "alice" }, { id: "bob" }]);
		assert.equal(await ledgerFingerprint(h), before);
		assert.equal(
			(await h.pool.query('SELECT "userId" FROM account WHERE "accountId"=\'synthetic-google-alice\'')).rows[0].userId,
			"alice",
		);
	});
	const ctx = await h.auth.$context;
	const bootstrap = await ctx.test.login({ userId: h.userId });
	h.headers = bootstrap.headers;
	h.headers.set("origin", h.origin);
	await h.check("legacy browser sessions are not silently adopted by the candidate authority", async () => {
		await h.pool.query(
			"INSERT INTO sessions(\"sessionToken\",\"userId\",expires) VALUES ('synthetic-legacy-session','alice',now()+interval '1 hour')",
		);
		assert.equal(
			await h.auth.api.getSession({
				headers: new Headers({ cookie: "authjs.session-token=synthetic-legacy-session" }),
			}),
			null,
		);
	});
	await h.check("candidate session resolves the same existing owner and receipt namespace", async () => {
		const session = await h.auth.api.getSession({ headers: h.headers });
		assert.equal(session?.user.id, h.userId);
		assert.equal(
			Number(
				(await h.pool.query('SELECT count(*) FROM mutation_receipts WHERE "ownerId"=$1', [session!.user.id])).rows[0]
					.count,
			),
			2,
		);
	});
	return { fingerprint: before, importedUsers: 2, quarantinedUsers: 1, googleLogin: "synthetic bindings only" };
}
