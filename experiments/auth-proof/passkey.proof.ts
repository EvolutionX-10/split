import assert from "node:assert/strict";
import { createHash, createPrivateKey, randomBytes, sign } from "node:crypto";
import { chromium, type Page } from "playwright-core";
import type { ProofHarness } from "./harness";
import { selectChromium } from "./browser";

type Assertion = {
	id: string;
	rawId: string;
	type: "public-key";
	response: {
		authenticatorData: string;
		clientDataJSON: string;
		signature: string;
		userHandle?: string;
	};
	clientExtensionResults: Record<string, never>;
};

/** Real Chromium ceremonies followed by independently signed negative assertions.
 * The exported virtual authenticator key remains in memory; nothing is persisted.
 * These test credentials must never be reused outside this disposable database.
 */
export async function runPasskeyProof(h: ProofHarness) {
	const executablePath = await selectChromium();
	if (!executablePath) throw new Error("Run bun run install:browser before the passkey proof");
	const browser = await chromium.launch({ headless: true, executablePath });
	try {
		const context = await browser.newContext();
		try {
			const login = await h.login();
			const cookie = login.get("cookie");
			assert.ok(cookie, "Fresh normal login must provide cookies");
			await context.addCookies(
				cookie.split(";").map((pair) => {
					const separator = pair.indexOf("=");
					assert.ok(separator > 0);
					return {
						name: pair.slice(0, separator).trim(),
						value: pair.slice(separator + 1).trim(),
						url: h.origin,
					};
				}),
			);
			const page = await context.newPage();
			const cdp = await context.newCDPSession(page);
			await cdp.send("WebAuthn.enable", { enableUI: false });
			const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
				options: {
					protocol: "ctap2",
					transport: "internal",
					hasResidentKey: true,
					hasUserVerification: true,
					isUserVerified: true,
					automaticPresenceSimulation: true,
				},
			});
			await page.goto(h.origin + "/proof");
			await page.waitForFunction(() => !!window.proofClient);

			await h.check("passkey: real browser enrollment preserves migrated user ID", async () => {
				const result = await page.evaluate(async () => {
					const registration = await window.proofClient.passkey.addPasskey({
						name: "Disposable Chromium proof credential",
						authenticatorAttachment: "platform",
					});
					return { failed: !!registration.error, userId: registration.data?.userId };
				});
				assert.equal(result.failed, false);
				assert.equal(result.userId, h.userId);
				const rows = await h.pool.query('SELECT "userId" FROM "passkey"');
				assert.deepEqual(rows.rows, [{ userId: h.userId }]);
			});

			async function signOut() {
				await page.evaluate(async () => {
					const result = await window.proofClient.signOut();
					if (result.error) throw new Error("Proof sign-out failed");
				});
				await assertSignedOut(page);
			}

			await h.check("passkey: stale sessions cannot enroll an additional credential", async () => {
				await h.pool.query('UPDATE session SET "createdAt"=now()-interval \'2 minutes\' WHERE "userId"=$1', [h.userId]);
				const result = await page.evaluate(async () => {
					const registration = await window.proofClient.passkey.addPasskey({ name: "Must not register" });
					return {
						failed: !!registration.error,
						code: registration.error && "code" in registration.error ? registration.error.code : undefined,
					};
				});
				assert.equal(result.failed, true);
				assert.equal(result.code, "SESSION_NOT_FRESH");
				assert.equal(Number((await h.pool.query("SELECT count(*) FROM passkey")).rows[0].count), 1);
			});
			await signOut();
			await h.check("passkey: real browser sign-in returns the same internal user", async () => {
				const result = await page.evaluate(async () => {
					const authentication = await window.proofClient.signIn.passkey();
					return { failed: !!authentication.error, userId: authentication.data?.user.id };
				});
				assert.equal(result.failed, false);
				assert.equal(result.userId, h.userId);
				await assertSignedIn(page, h.userId);
			});
			await signOut();

			// A valid assertion with independently controlled signed fields proves the
			// negative cases below are not merely rejected for broken signatures.
			const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
			assert.equal(credentials.length, 1);
			const credential = credentials[0];
			assert.equal(credential.rpId, "localhost");
			assert.equal(credential.isResidentCredential, true);
			const key = createPrivateKey({
				key: Buffer.from(credential.privateKey, "base64"),
				format: "der",
				type: "pkcs8",
			});
			let counter = credential.signCount;
			const id = Buffer.from(credential.credentialId, "base64").toString("base64url");
			const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest();
			function signedAssertion(
				challenge: string,
				override: { origin?: string; rpId?: string; userVerified?: boolean } = {},
			): Assertion {
				const clientData = Buffer.from(
					JSON.stringify({
						type: "webauthn.get",
						challenge,
						origin: override.origin ?? h.origin,
						crossOrigin: false,
					}),
				);
				const authenticatorData = Buffer.alloc(37);
				sha256(override.rpId ?? "localhost").copy(authenticatorData);
				authenticatorData[32] = override.userVerified === false ? 0x01 : 0x05; // UP, optionally UV.
				authenticatorData.writeUInt32BE(++counter, 33);
				const signature = sign(
					key.asymmetricKeyType === "ed25519" ? null : "sha256",
					Buffer.concat([authenticatorData, sha256(clientData)]),
					key,
				);
				return {
					id,
					rawId: id,
					type: "public-key",
					clientExtensionResults: {},
					response: {
						authenticatorData: authenticatorData.toString("base64url"),
						clientDataJSON: clientData.toString("base64url"),
						signature: signature.toString("base64url"),
						...(credential.userHandle
							? { userHandle: Buffer.from(credential.userHandle, "base64").toString("base64url") }
							: {}),
					},
				};
			}
			async function challenge() {
				const response = await page.evaluate(async () => {
					const result = await fetch("/api/auth/passkey/generate-authenticate-options");
					return { status: result.status, body: await result.json() };
				});
				assert.equal(response.status, 200);
				const options = response.body;
				assert.equal(options.rpId, "localhost");
				assert.equal(options.userVerification, "required");
				assert.equal(typeof options.challenge, "string");
				return options.challenge as string;
			}
			async function verify(response: Assertion) {
				return page.evaluate(async (assertion) => {
					const result = await fetch("/api/auth/passkey/verify-authentication", {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ response: assertion }),
					});
					const body = await result.json();
					return {
						status: result.status,
						code: body.code as string | undefined,
						userId: body.user?.id as string | undefined,
					};
				}, response);
			}

			let consumed: Assertion;
			await h.check("passkey: independently signed control assertion succeeds", async () => {
				consumed = signedAssertion(await challenge());
				const response = await verify(consumed);
				assert.equal(response.status, 200);
				assert.equal(response.userId, h.userId);
				await assertSignedIn(page, h.userId);
			});
			await signOut();
			await h.check("passkey: consumed challenge cannot create another session", async () => {
				const response = await verify(consumed!);
				assert.equal(response.status, 400);
				assert.equal(response.code, "CHALLENGE_NOT_FOUND");
				await assertSignedOut(page);
			});

			for (const variant of ["challenge", "origin", "rpId", "userVerification"] as const) {
				await h.check("passkey: server rejects signed wrong " + variant, async () => {
					const expected = await challenge();
					const assertion = signedAssertion(
						variant === "challenge" ? randomBytes(32).toString("base64url") : expected,
						{
							...(variant === "origin" ? { origin: "https://wrong-origin.example.test" } : {}),
							...(variant === "rpId" ? { rpId: "wrong-rp.example.test" } : {}),
							...(variant === "userVerification" ? { userVerified: false } : {}),
						},
					);
					const response = await verify(assertion);
					assert.equal(response.status, 400);
					assert.equal(response.code, "AUTHENTICATION_FAILED");
					await assertSignedOut(page);
				});
			}
			await h.check("passkey: rejected assertions leave the original credential usable", async () => {
				const response = await verify(signedAssertion(await challenge()));
				assert.equal(response.status, 200);
				assert.equal(response.userId, h.userId);
				const rows = await h.pool.query('SELECT "userId" FROM "passkey"');
				assert.deepEqual(rows.rows, [{ userId: h.userId }]);
			});
			await signOut();
			return { engine: "Chromium", browser: browser.version(), syntheticResidentCredentials: 1, negativeAssertions: 5 };
		} finally {
			await context.close();
		}
	} finally {
		await browser.close();
	}
}

async function sessionSummary(page: Page) {
	return page.evaluate(async () => {
		const response = await fetch("/api/auth/get-session");
		const body = await response.json();
		return { status: response.status, userId: body?.user?.id as string | undefined, empty: body === null };
	});
}
async function assertSignedOut(page: Page) {
	const response = await sessionSummary(page);
	assert.equal(response.status, 200);
	assert.equal(response.empty, true);
}
async function assertSignedIn(page: Page, userId: string) {
	const response = await sessionSummary(page);
	assert.equal(response.status, 200);
	assert.equal(response.userId, userId);
}
