import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { oauthProviderResourceClient } from "@better-auth/oauth-provider/resource-client";
import { isAPIError } from "better-auth/api";
import { decodeJwt, decodeProtectedHeader } from "jose";
import type { ProofHarness } from "./harness";

type Tokens = {
	access_token: string;
	refresh_token: string;
	id_token: string;
	token_type: string;
	expires_in: number;
	scope: string;
};

/** Protocol-only proof: no system browser, live Google, or native client is involved. */
export async function runOAuthProof(h: ProofHarness) {
	const headers = await h.login();
	const issuer = `${h.origin}/api/auth`;
	const callback = "com.evolutionx.split.proof:/oauth/callback";
	const resourceClient = oauthProviderResourceClient(h.auth).getActions();
	const random = () => randomBytes(32).toString("base64url");
	const createClient = (name: string) =>
		h.auth.api.adminCreateOAuthClient({
			headers,
			body: {
				client_name: name,
				redirect_uris: [callback],
				token_endpoint_auth_method: "none",
				application_type: "native",
				grant_types: ["authorization_code", "refresh_token"],
				scope: "openid offline_access ledger:read",
				resources: [h.resource],
				skip_consent: true,
			},
		});
	const client = await h.check("OAuth public client has no client secret", async () => {
		const created = await createClient("Isolated native protocol fixture");
		assert.equal(created.token_endpoint_auth_method, "none");
		assert.ok(!created.client_secret, "A public fixture must not receive a secret");
		return created;
	});
	const otherClient = await createClient("Other isolated native fixture");
	await h.check("OAuth discovery advertises the tested issuer and S256 flow", async () => {
		const response = await h.auth.handler(new Request(`${issuer}/.well-known/openid-configuration`));
		assert.equal(response.status, 200);
		const metadata = (await response.json()) as {
			issuer: string;
			authorization_endpoint: string;
			token_endpoint: string;
			code_challenge_methods_supported: string[];
		};
		assert.equal(metadata.issuer, issuer);
		assert.equal(metadata.authorization_endpoint, `${issuer}/oauth2/authorize`);
		assert.equal(metadata.token_endpoint, `${issuer}/oauth2/token`);
		assert.deepEqual(metadata.code_challenge_methods_supported, ["S256"]);
	});
	const post = (path: string, body: Record<string, string>) =>
		h.auth.handler(
			new Request(`${issuer}${path}`, {
				method: "POST",
				headers: { "content-type": "application/x-www-form-urlencoded" },
				body: new URLSearchParams(body),
			}),
		);
	const expectError = async (response: Response, code: string) => {
		assert.equal(response.status, 400, `Expected OAuth rejection: ${code}`);
		const body = (await response.json()) as { error?: string };
		assert.equal(body.error, code);
	};
	const invalidToken = (error: unknown) =>
		isAPIError(error) && error.statusCode === 401 && error.body?.error === "invalid_token";
	const insufficientScope = (error: unknown) =>
		isAPIError(error) && error.statusCode === 403 && error.body?.error === "insufficient_scope";
	const authorize = async (overrides: Record<string, string | undefined> = {}) => {
		const verifier = random();
		const state = random();
		const nonce = random();
		const query = new URLSearchParams({
			response_type: "code",
			client_id: client.client_id,
			redirect_uri: callback,
			scope: "openid offline_access ledger:read",
			state,
			nonce,
			code_challenge: createHash("sha256").update(verifier).digest("base64url"),
			code_challenge_method: "S256",
			resource: h.resource,
		});
		for (const [key, value] of Object.entries(overrides)) {
			if (value === undefined) query.delete(key);
			else query.set(key, value);
		}
		const response = await h.auth.handler(new Request(`${issuer}/oauth2/authorize?${query}`, { headers }));
		assert.equal(response.status, 302, "Authorization must return a redirect");
		const location = response.headers.get("location");
		assert.ok(location, "Authorization redirect must include Location");
		return { location: new URL(location, h.origin), verifier, state, nonce };
	};
	const grant = async (clientId = client.client_id) => {
		const result = await authorize({ client_id: clientId });
		assert.equal(result.location.protocol, "com.evolutionx.split.proof:");
		assert.equal(result.location.pathname, "/oauth/callback");
		assert.equal(result.location.searchParams.get("state"), result.state);
		assert.equal(result.location.searchParams.get("iss"), issuer);
		const code = result.location.searchParams.get("code");
		assert.ok(code, "Authenticated authorization must issue a code");
		return {
			...result,
			form: {
				grant_type: "authorization_code",
				client_id: clientId,
				redirect_uri: callback,
				code,
				code_verifier: result.verifier,
				resource: h.resource,
			},
		};
	};
	const exchange = async (form: Record<string, string>) => {
		const response = await post("/oauth2/token", form);
		assert.equal(response.status, 200, "Valid public-client exchange must succeed");
		assert.match(response.headers.get("cache-control") ?? "", /no-store/i);
		const tokens = (await response.json()) as Tokens;
		for (const name of ["access_token", "refresh_token", "id_token"] as const) {
			assert.ok(
				typeof tokens[name] === "string" && tokens[name].length > 0,
				`Successful fixture flow must issue ${name}`,
			);
		}
		assert.equal(tokens.token_type.toLowerCase(), "bearer");
		return tokens;
	};
	const verify = async (token: string, overrides: { issuer?: string; audience?: string; scopes?: string[] } = {}) => {
		const payload = await resourceClient.verifyAccessTokenRequest(
			new Request(h.resource, { headers: { authorization: `Bearer ${token}` } }),
			{
				verifyOptions: {
					issuer: overrides.issuer ?? issuer,
					audience: overrides.audience ?? h.resource,
					typ: "at+jwt",
					requiredClaims: ["azp"],
				},
				requiredScopes: overrides.scopes ?? ["ledger:read"],
			},
		);
		// Split's resource policy must bind the grant to a registered first-party client.
		if (payload.azp !== client.client_id) throw new Error("Unexpected OAuth client");
		assert.equal(payload.sub, h.userId);
		return payload;
	};

	await h.check("OAuth exact callback blocks unregistered paths and hosts", async () => {
		for (const redirect_uri of [`${callback}/other`, "https://unregistered.example.invalid/callback"]) {
			const result = await authorize({ redirect_uri });
			assert.equal(result.location.origin, h.origin);
			assert.ok(result.location.searchParams.has("error"));
			assert.ok(!result.location.searchParams.has("code"));
		}
	});
	await h.check("OAuth requires S256 and a linked API resource", async () => {
		for (const overrides of [
			{ code_challenge: undefined, code_challenge_method: undefined },
			{ code_challenge_method: "plain" },
			{ resource: `${h.origin}/unlinked-ledger` },
		]) {
			const result = await authorize(overrides);
			assert.ok(result.location.searchParams.has("error"));
			assert.ok(!result.location.searchParams.has("code"));
		}
	});
	await h.check("OAuth PKCE rejects missing/wrong verifiers and code bindings", async () => {
		const issued = await grant();
		const { code_verifier: _verifier, ...missingVerifier } = issued.form;
		await expectError(await post("/oauth2/token", missingVerifier), "invalid_request");
		await expectError(
			await post("/oauth2/token", {
				...issued.form,
				code_verifier: random(),
			}),
			"invalid_grant",
		);
		await expectError(
			await post("/oauth2/token", {
				...issued.form,
				redirect_uri: `${callback}/other`,
			}),
			"invalid_grant",
		);
		await expectError(
			await post("/oauth2/token", {
				...issued.form,
				client_id: otherClient.client_id,
			}),
			"invalid_grant",
		);
		// Failed request-level checks must not consume the rightful client's code.
		const tokens = await exchange(issued.form);
		const payload = await verify(tokens.access_token);
		assert.equal(decodeProtectedHeader(tokens.access_token).typ, "at+jwt");
		assert.ok(typeof payload.exp === "number" && typeof payload.iat === "number");
		assert.equal(payload.exp - payload.iat, 5);
		assert.equal(decodeJwt(tokens.id_token).nonce, issued.nonce);
		await expectError(await post("/oauth2/token", issued.form), "invalid_grant");
		// Reusing a redeemed code must also invalidate its refresh grant.
		await expectError(
			await post("/oauth2/token", {
				grant_type: "refresh_token",
				client_id: client.client_id,
				refresh_token: tokens.refresh_token,
				resource: h.resource,
			}),
			"invalid_grant",
		);
	});
	await h.check("OAuth API rejects wrong issuer/audience/scope/client and ID tokens", async () => {
		const tokens = await exchange((await grant()).form);
		await verify(tokens.access_token);
		await assert.rejects(() => verify(tokens.access_token, { issuer: `${issuer}/other` }), invalidToken);
		await assert.rejects(() => verify(tokens.access_token, { audience: `${h.origin}/other` }), invalidToken);
		await assert.rejects(() => verify(tokens.access_token, { scopes: ["ledger:write"] }), insufficientScope);
		await assert.rejects(() => verify(tokens.id_token), invalidToken);
		const otherTokens = await exchange((await grant(otherClient.client_id)).form);
		await assert.rejects(() => verify(otherTokens.access_token), /Unexpected OAuth client/);
	});
	await h.check("OAuth API rejects same-key session JWTs and disables browser token route", async () => {
		const response = await h.auth.handler(new Request(`${issuer}/token`, { headers }));
		assert.equal(response.status, 404);
		// Invoke the server-only API to obtain the actual session JWT for rejection.
		const sessionJwt = await h.auth.api.getToken({ headers });
		await assert.rejects(() => verify(sessionJwt.token), invalidToken);
		// Match issuer/audience/client/scope deliberately, isolating the token-type check.
		const sameKeyJwt = await h.auth.api.signJWT({
			body: {
				payload: {
					sub: h.userId,
					aud: h.resource,
					azp: client.client_id,
					scope: "ledger:read",
					iss: issuer,
				},
			},
		});
		// Positive control: its signature and claims pass without the token-type policy.
		await resourceClient.verifyAccessTokenRequest(
			new Request(h.resource, { headers: { authorization: `Bearer ${sameKeyJwt.token}` } }),
			{ verifyOptions: { issuer, audience: h.resource, requiredClaims: ["azp"] }, requiredScopes: ["ledger:read"] },
		);
		await assert.rejects(() => verify(sameKeyJwt.token), invalidToken);
	});
	await h.check("OAuth boundary rejects mixed principals and session cookies as bearer tokens", async () => {
		const tokens = await exchange((await grant()).form);
		const ctx = await h.auth.$context;
		const bob = await ctx.test.login({ userId: "bob" });
		assert.equal((await h.auth.api.getSession({ headers: bob.headers }))?.user.id, "bob");
		// Proof-only adapter, not a shipped API. Every supplied credential must verify;
		// an invalid bearer never falls back to a cookie, or an invalid cookie to bearer.
		const principal = async (requestHeaders: Headers) => {
			let bearerId: string | undefined;
			let cookieId: string | undefined;
			const authorization = requestHeaders.get("authorization");
			if (authorization !== null) {
				if (!/^Bearer \S+$/.test(authorization)) throw new Error("Unsupported authorization");
				bearerId = (await verify(authorization.slice(7))).sub;
			}
			if (requestHeaders.has("cookie")) {
				const session = await h.auth.api.getSession({
					headers: requestHeaders,
					query: { disableCookieCache: true },
				});
				if (!session) throw new Error("Invalid browser session");
				cookieId = session.user.id;
			}
			if (bearerId && cookieId && bearerId !== cookieId) throw new Error("Conflicting authenticated principals");
			const id = bearerId ?? cookieId;
			if (!id) throw new Error("Authentication required");
			return id;
		};
		const aliceBearer = new Headers({ authorization: `Bearer ${tokens.access_token}` });
		assert.equal(await principal(aliceBearer), h.userId);
		assert.equal(await principal(headers), h.userId);
		const matching = new Headers(headers);
		matching.set("authorization", `Bearer ${tokens.access_token}`);
		assert.equal(await principal(matching), h.userId);
		const conflicting = new Headers(bob.headers);
		conflicting.set("authorization", `Bearer ${tokens.access_token}`);
		await assert.rejects(() => principal(conflicting), /Conflicting authenticated principals/);
		const cookieName = ctx.authCookies.sessionToken.name;
		const signedCookie = headers
			.get("cookie")
			?.split(/;\s*/)
			.find((cookie) => cookie.startsWith(`${cookieName}=`))
			?.slice(cookieName.length + 1);
		assert.ok(signedCookie, "Fixture must contain the actual signed session cookie");
		const invalidBearer = new Headers(headers);
		invalidBearer.set("authorization", `Bearer ${signedCookie}`);
		await assert.rejects(() => principal(invalidBearer), invalidToken);
		const invalidCookie = new Headers(aliceBearer);
		invalidCookie.set("cookie", `${cookieName}=invalid-proof-session`);
		await assert.rejects(() => principal(invalidCookie), /Invalid browser session/);
		await assert.rejects(() => principal(new Headers()), /Authentication required/);
	});
	await h.check("OAuth refresh rotates and replay invalidates the token family", async () => {
		const original = await exchange((await grant()).form);
		const form = {
			grant_type: "refresh_token",
			client_id: client.client_id,
			refresh_token: original.refresh_token,
			resource: h.resource,
		};
		await expectError(
			await post("/oauth2/token", {
				...form,
				scope: "ledger:write",
			}),
			"invalid_scope",
		);
		await expectError(
			await post("/oauth2/token", {
				...form,
				resource: `${h.origin}/unlinked-ledger`,
			}),
			"invalid_target",
		);
		const rotated = await exchange(form);
		assert.ok(rotated.refresh_token !== original.refresh_token, "Refresh must rotate");
		await verify(rotated.access_token);
		await expectError(await post("/oauth2/token", form), "invalid_grant");
		await expectError(
			await post("/oauth2/token", {
				...form,
				refresh_token: rotated.refresh_token,
			}),
			"invalid_grant",
		);
	});
	const residual = await h.check("OAuth revokes refresh; local access JWT lasts until expiry", async () => {
		const tokens = await exchange((await grant()).form);
		const payload = await verify(tokens.access_token);
		assert.ok(typeof payload.exp === "number");
		await expectError(
			await post("/oauth2/revoke", {
				client_id: client.client_id,
				token: tokens.access_token,
				token_type_hint: "access_token",
			}),
			"unsupported_token_type",
		);
		const response = await post("/oauth2/revoke", {
			client_id: client.client_id,
			token: tokens.refresh_token,
			token_type_hint: "refresh_token",
		});
		assert.equal(response.status, 200);
		await expectError(
			await post("/oauth2/token", {
				grant_type: "refresh_token",
				client_id: client.client_id,
				refresh_token: tokens.refresh_token,
				resource: h.resource,
			}),
			"invalid_grant",
		);
		await verify(tokens.access_token);
		const remainingMs = payload.exp * 1000 - Date.now();
		assert.ok(remainingMs > 0 && remainingMs <= 5000, "Residual JWT validity must be bounded");
		await new Promise((resolve) => setTimeout(resolve, remainingMs + 50));
		await assert.rejects(
			() => verify(tokens.access_token),
			(error: unknown) => invalidToken(error) && isAPIError(error) && error.body?.error_description === "token expired",
		);
		return { remainingMsAtRefreshRevocation: remainingMs, observedExpiry: true };
	});
	return {
		publicClient: true,
		pkce: "S256",
		accessTokenTtlSeconds: 5,
		refreshReplayGraceSeconds: 0,
		...residual,
	};
}
