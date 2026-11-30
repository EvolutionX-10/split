import assert from "node:assert/strict";
import { responseCookies, type ProofHarness } from "./harness";

// Proof-only server method. No endpoint accepting a target account ID is registered.
async function guardedSetPassword(h: ProofHarness, headers: Headers, password: string) {
	const session = await h.auth.api.getSession({ headers, query: { disableCookieCache: true } });
	if (!session?.user.emailVerified || Date.now() - new Date(session.session.createdAt).getTime() >= 60_000)
		throw new Error("Fresh verified account proof is required");
	return h.auth.api.setPassword({ headers, body: { newPassword: password } });
}
export async function runPasswordProof(h: ProofHarness) {
	const post = (path: string, body: unknown, headers: HeadersInit = {}) =>
		fetch(h.origin + "/api/auth" + path, {
			method: "POST",
			headers: { origin: h.origin, "content-type": "application/json", ...Object.fromEntries(new Headers(headers)) },
			body: JSON.stringify(body),
		});
	await h.check("password enrollment requires an authenticated fresh verified account", async () => {
		await assert.rejects(guardedSetPassword(h, new Headers(), h.password));
		await h.pool.query('UPDATE session SET "createdAt"=now()-interval \'2 minutes\' WHERE "userId"=$1', [h.userId]);
		await assert.rejects(guardedSetPassword(h, h.headers, h.password), /Fresh verified/);
		const ctx = await h.auth.$context;
		h.headers = (await ctx.test.login({ userId: h.userId })).headers;
		h.headers.set("origin", h.origin);
		await guardedSetPassword(h, h.headers, h.password);
		assert.equal(
			(await h.pool.query('SELECT "userId" FROM account WHERE "providerId"=\'credential\'')).rows[0].userId,
			h.userId,
		);
		assert.notEqual(
			(await h.pool.query("SELECT password FROM account WHERE \"providerId\"='credential'")).rows[0].password,
			h.password,
		);
		assert.equal((await post("/set-password", { newPassword: h.password }, h.headers)).status, 404);
	});
	await h.check("password sign-in preserves the Google-linked ID and rejects wrong passwords", async () => {
		assert.equal(
			(await post("/sign-in/email", { email: "alice@example.test", password: "wrong password" })).status,
			401,
		);
		h.headers = await h.login();
		assert.equal((await h.auth.api.getSession({ headers: h.headers }))?.user.id, h.userId);
		assert.equal(Number((await h.pool.query("SELECT count(*) FROM \"user\" WHERE id='alice'")).rows[0].count), 1);
		const invalidOrigin = await post(
			"/sign-in/email",
			{ email: "alice@example.test", password: h.password },
			{ origin: "https://untrusted.example" },
		);
		assert.equal(invalidOrigin.status, 403);
	});
	await h.check("unverified signup must verify through the local mail sink before password login", async () => {
		const email = "new-proof@example.test";
		assert.equal(
			(await post("/sign-up/email", { name: "New synthetic user", email, password: h.password })).status,
			200,
		);
		assert.equal((await post("/sign-in/email", { email, password: h.password })).status, 403);
		const mail = h.mail.find((m) => m.kind === "verify");
		assert.ok(mail);
		const verified = await fetch(mail.url, { redirect: "manual" });
		assert.equal(verified.status, 302);
		assert.equal(new URL(verified.headers.get("location")!, h.origin).origin, h.origin);
		const response = await post("/sign-in/email", { email, password: h.password });
		assert.equal(response.status, 200);
		const newHeaders = responseCookies(response, h.origin);
		const session = await h.auth.api.getSession({ headers: newHeaders });
		assert.equal(session?.user.emailVerified, true);
		assert.notEqual(session?.user.id, h.userId);
		const bad = new URL(mail.url);
		bad.searchParams.set("token", "invalid-proof-token");
		const rejected = await fetch(bad, { redirect: "manual" });
		assert.equal(rejected.status, 302);
		assert.ok(new URL(rejected.headers.get("location")!, h.origin).searchParams.has("error"));
	});
	await h.check("reset responses do not disclose existence and callback origins are checked", async () => {
		const known = await post("/request-password-reset", {
			email: "alice@example.test",
			redirectTo: h.origin + "/proof",
		});
		const unknown = await post("/request-password-reset", {
			email: "missing@example.test",
			redirectTo: h.origin + "/proof",
		});
		assert.equal(known.status, 200);
		assert.equal(unknown.status, 200);
		assert.deepEqual(await known.json(), await unknown.json());
		assert.equal(
			(
				await post("/request-password-reset", {
					email: "alice@example.test",
					redirectTo: "https://untrusted.example/reset",
				})
			).status,
			403,
		);
	});
	await h.check("password reset tokens expire and are consumed once; reset revokes old sessions", async () => {
		const expired = h.mail.filter((m) => m.kind === "reset").at(-1);
		assert.ok(expired);
		await h.pool.query("UPDATE verification SET \"expiresAt\"=now()-interval '1 minute'");
		assert.equal((await post("/reset-password", { token: expired.token, newPassword: h.password })).status, 400);
		assert.equal((await post("/request-password-reset", { email: "alice@example.test" })).status, 200);
		const reset = h.mail.filter((m) => m.kind === "reset").at(-1);
		assert.ok(reset);
		const oldHeaders = h.headers;
		const oldPassword = h.password;
		h.password = "new proof only passphrase 456!";
		assert.equal((await post("/reset-password", { token: reset.token, newPassword: h.password })).status, 200);
		assert.equal((await post("/reset-password", { token: reset.token, newPassword: h.password })).status, 400);
		assert.equal(await h.auth.api.getSession({ headers: oldHeaders }), null);
		assert.equal((await post("/sign-in/email", { email: "alice@example.test", password: oldPassword })).status, 401);
		h.headers = await h.login();
	});
	await h.check("sign-out invalidates the authoritative session", async () => {
		const headers = await h.login();
		assert.equal((await post("/sign-out", {}, headers)).status, 200);
		assert.equal(await h.auth.api.getSession({ headers }), null);
	});
	await h.check("database-backed reset throttling ignores forged client IP headers", async () => {
		let blocked = false;
		for (let i = 0; i < 8; i++) {
			const response = await post(
				"/request-password-reset",
				{ email: "missing@example.test" },
				{ "x-forwarded-for": `192.0.2.${i + 1}` },
			);
			if (response.status === 429) {
				blocked = true;
				break;
			}
		}
		assert.equal(blocked, true);
	});
	h.headers = await h.login();
	return {
		hash: "Library default scrypt; parameters not a production calibration",
		mail: "In-memory sink only",
		enrollment: "Guarded server method; initial Google session is a privileged fixture",
	};
}
