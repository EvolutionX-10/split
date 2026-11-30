import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { jwt, testUtils } from "better-auth/plugins";
import { passkey } from "@better-auth/passkey";
import { oauthProvider } from "@better-auth/oauth-provider";
import { Pool } from "pg";
import assert from "node:assert/strict";

export type Mail = { kind: "verify" | "reset"; userId: string; url: string; token: string };
export function createProofAuth(pool: Pool, origin: string, mail: Mail[]) {
	return betterAuth({
		appName: "Split isolated auth proof",
		baseURL: origin,
		secret: randomBytes(48).toString("base64url"),
		database: pool,
		trustedOrigins: [origin],
		disabledPaths: ["/token"],
		telemetry: { enabled: false },
		logger: { disabled: true },
		advanced: { cookiePrefix: "split-auth-proof", ipAddress: { ipAddressHeaders: ["x-forwarded-for"] } },
		session: { expiresIn: 3600, freshAge: 60, cookieCache: { enabled: false } },
		account: { accountLinking: { enabled: false } },
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 15,
			maxPasswordLength: 128,
			requireEmailVerification: true,
			resetPasswordTokenExpiresIn: 60,
			revokeSessionsOnPasswordReset: true,
			sendResetPassword: async ({ user, url, token }) => {
				mail.push({ kind: "reset", userId: user.id, url, token });
			},
		},
		emailVerification: {
			sendOnSignUp: true,
			expiresIn: 60,
			sendVerificationEmail: async ({ user, url, token }) => {
				mail.push({ kind: "verify", userId: user.id, url, token });
			},
		},
		rateLimit: {
			enabled: true,
			storage: "database",
			window: 60,
			max: 1000,
			customRules: { "/sign-in/email": { window: 60, max: 1000 }, "/request-password-reset": { window: 60, max: 6 } },
		},
		plugins: [
			jwt({ disableSettingJwtHeader: true }),
			oauthProvider({
				loginPage: "/proof",
				consentPage: "/consent",
				scopes: ["openid", "offline_access", "ledger:read"],
				resources: [
					{
						identifier: origin + "/ledger",
						allowedScopes: ["openid", "offline_access", "ledger:read"],
						accessTokenTtl: 5,
					},
				],
				refreshTokenReuseInterval: 0,
			}),
			passkey({
				rpID: "localhost",
				rpName: "Split proof",
				origin,
				authenticatorSelection: { residentKey: "required", userVerification: "required" },
			}),
			// Privileged fixture helpers have no public routes; never include in shipping auth.
			testUtils(),
		],
	});
}
export type ProofHarness = {
	auth: ReturnType<typeof createProofAuth>;
	origin: string;
	resource: string;
	headers: Headers;
	userId: string;
	pool: Pool;
	mail: Mail[];
	password: string;
	check<T>(name: string, work: () => Promise<T>): Promise<T>;
	login(): Promise<Headers>;
};
export function responseCookies(response: Response, origin: string) {
	const cookies = response.headers
		.getSetCookie()
		.map((value) => value.split(";")[0])
		.join("; ");
	assert.ok(cookies, "A real sign-in must return a session cookie");
	return new Headers({ cookie: cookies, origin });
}
export function validateProofTarget(target: string | undefined) {
	if (!target) throw new Error("Set AUTH_PROOF_DATABASE_URL explicitly to a dedicated local *_test database");
	let url: URL;
	try {
		url = new URL(target);
	} catch {
		throw new Error("AUTH_PROOF_DATABASE_URL is not a valid PostgreSQL URI");
	}
	if (
		!["postgres:", "postgresql:"].includes(url.protocol) ||
		!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
		!/^\/[a-zA-Z0-9_]+_test$/.test(url.pathname) ||
		url.search ||
		url.hash
	)
		throw new Error("Auth proof requires local PostgreSQL, a *_test database, and no URI query/fragment overrides");
	return target;
}
export async function createHarness() {
	const target = validateProofTarget(process.env.AUTH_PROOF_DATABASE_URL);
	const schema = "auth_proof_" + randomUUID().replaceAll("-", "");
	const admin = new Pool({ connectionString: target, max: 1, connectionTimeoutMillis: 5000 });
	let created = false;
	let server: ReturnType<typeof Bun.serve> | undefined;
	const pool = new Pool({
		connectionString: target,
		options: `-c search_path=${schema}`,
		max: 5,
		connectionTimeoutMillis: 5000,
	});
	const mail: Mail[] = [];
	const checks: { name: string; status: "passed"; durationMs: number }[] = [];
	let auth: ReturnType<typeof createProofAuth> | undefined;
	let browserScript: string | undefined;
	const close = async () => {
		try {
			await server?.stop(true);
		} finally {
			try {
				await pool.end();
			} finally {
				try {
					if (created) await admin.query(`DROP SCHEMA "${schema}" CASCADE`);
				} finally {
					await admin.end();
				}
			}
		}
	};
	try {
		await admin.query(`CREATE SCHEMA "${schema}"`);
		created = true;
		const effective = (await pool.query("SELECT current_database() AS db, current_schema() AS schema")).rows[0];
		assert.equal(effective.db, new URL(target).pathname.slice(1));
		assert.equal(effective.schema, schema, "Migration connection must use its generated schema");
		server = Bun.serve({
			hostname: "127.0.0.1",
			port: 0,
			async fetch(request, server) {
				const path = new URL(request.url).pathname;
				if (path === "/proof")
					return new Response(
						'<!doctype html><title>Isolated passkey proof</title><h1>Split authentication proof</h1><script type="module" src="/proof-client.js"></script>',
						{ headers: { "content-type": "text/html", "cache-control": "no-store" } },
					);
				if (path === "/proof-client.js" && browserScript)
					return new Response(browserScript, {
						headers: { "content-type": "application/javascript", "cache-control": "no-store" },
					});
				if (!auth || !path.startsWith("/api/auth/")) return new Response("Not found", { status: 404 });
				// The loopback fixture is its own trusted proxy; clients cannot choose limiter IPs.
				const headers = new Headers(request.headers);
				headers.set("x-forwarded-for", server.requestIP(request)?.address ?? "127.0.0.1");
				return auth.handler(new Request(request, { headers }));
			},
		});
		const origin = `http://localhost:${server.port}`;
		auth = createProofAuth(pool, origin, mail);

		// The import proof intentionally starts from the historical schema that allowed
		// ambiguous bindings. Never weaken the current schema to inject these fixtures.
		const legacyTags = [
			"0000_mighty_skrulls",
			"0001_unique_group_members",
			"0002_mutation_receipts",
			"0003_expense_history_indexes",
		];
		const journal = JSON.parse(
			await readFile(new URL("../../drizzle/meta/_journal.json", import.meta.url), "utf8"),
		) as { entries: { tag: string }[] };
		assert.ok(
			legacyTags.every((tag) => journal.entries.some((entry) => entry.tag === tag)),
			"Historical migration fixture is incomplete",
		);
		for (const tag of legacyTags) {
			const sql = await readFile(new URL(`../../drizzle/${tag}.sql`, import.meta.url), "utf8");
			await pool.query(sql.replaceAll('"public".', `"${schema}".`));
		}
		const migration = await getMigrations(auth.options);
		await migration.runMigrations();
		const h: ProofHarness = {
			auth,
			origin,
			resource: origin + "/ledger",
			pool,
			mail,
			headers: new Headers({ origin }),
			userId: "alice",
			password: "proof only long passphrase 123!",
			async check(name, work) {
				const start = performance.now();
				try {
					const result = await work();
					checks.push({ name, status: "passed", durationMs: Math.round(performance.now() - start) });
					console.log("PASS " + name);
					return result;
				} catch (error) {
					if (process.env.AUTH_PROOF_DEBUG === "1" && error instanceof Error) {
						const failure = error as Error & { actual?: unknown; expected?: unknown; code?: string };
						console.error({
							name: error.name,
							code: failure.code,
							actual: typeof failure.actual === "number" ? failure.actual : undefined,
							expected: typeof failure.expected === "number" ? failure.expected : undefined,
							frames: error.stack
								?.split("\n")
								.filter((line) => line.trim().startsWith("at "))
								.slice(0, 4),
						});
					}
					throw new Error("Proof failed: " + name);
				}
			},
			async login() {
				const response = await fetch(origin + "/api/auth/sign-in/email", {
					method: "POST",
					headers: { origin, "content-type": "application/json" },
					body: JSON.stringify({ email: "alice@example.test", password: h.password }),
				});
				assert.equal(response.status, 200, "Normal password sign-in must succeed");
				return responseCookies(response, origin);
			},
		};
		return {
			h,
			checks,
			close,
			async prepareBrowser() {
				const result = await Bun.build({
					entrypoints: [new URL("passkey-client.ts", import.meta.url).pathname],
					target: "browser",
					minify: true,
				});
				if (!result.success) throw new Error("Could not build local passkey proof client");
				browserScript = await result.outputs[0].text();
			},
		};
	} catch (error) {
		await close();
		throw error;
	}
}
