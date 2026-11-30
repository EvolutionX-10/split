import { createHarness, validateProofTarget } from "./harness";
import assert from "node:assert/strict";
import { runMigrationProof, ledgerFingerprint } from "./migration.proof";
import { runPasswordProof } from "./password.proof";
import { runOAuthProof } from "./oauth.proof";

async function main() {
	const proof = await createHarness();
	let report: unknown;
	try {
		await proof.h.check("isolation refuses remote databases and PostgreSQL URI overrides", async () => {
			for (const target of [
				undefined,
				"postgres://remote.example/demo_test",
				"postgres://localhost/demo",
				"postgres://localhost/demo_test?host=remote.example",
				"postgres://localhost/demo_test?options=-c%20search_path%3Dpublic",
				"postgres://localhost/demo_test?dbname=production",
				"postgres://localhost/demo_test#fragment",
				"http://localhost/demo_test",
			])
				assert.throws(() => validateProofTarget(target));
			assert.equal(validateProofTarget("postgres://localhost/safe_test"), "postgres://localhost/safe_test");
			assert.throws(
				() => validateProofTarget("postgres://user:do-not-log-this@localhost:bad/demo_test"),
				(error: unknown) => error instanceof Error && !error.message.includes("do-not-log-this") && !("input" in error),
			);
		});
		const migration = await runMigrationProof(proof.h);
		const password = await runPasswordProof(proof.h);
		const oauth = await runOAuthProof(proof.h);
		let passkey: unknown = "Not requested; use --browser";
		if (process.argv.includes("--browser")) {
			await proof.prepareBrowser();
			const { runPasskeyProof } = await import("./passkey.proof");
			passkey = await runPasskeyProof(proof.h);
		}
		await proof.h.check(
			"authentication proof leaves original financial records and receipt hashes unchanged",
			async () => {
				if ((await ledgerFingerprint(proof.h)) !== migration.fingerprint) throw new Error("Legacy ledger changed");
			},
		);
		report = {
			executedAt: new Date().toISOString(),
			candidate: "Better Auth 1.7.29",
			database: "Disposable local PostgreSQL schema",
			checks: proof.checks,
			migration,
			password,
			oauth,
			passkey,
			cleanup: "completed before report was written",
		};
	} finally {
		await proof.close();
	}
	if (process.env.AUTH_PROOF_REPORT)
		await Bun.write(process.env.AUTH_PROOF_REPORT, JSON.stringify(report, null, 2) + "\n");
	console.log(`Completed ${proof.checks.length} authentication proof checks`);
}
await main().catch((error: unknown) => {
	const message =
		error instanceof Error && error.message.startsWith("Proof failed: ")
			? error.message
			: "Authentication proof setup, transport or cleanup failed";
	console.error(message);
	if (process.env.AUTH_PROOF_DEBUG === "1" && error instanceof Error)
		console.error(
			error.stack
				?.split("\n")
				.filter((line) => line.trim().startsWith("at "))
				.slice(0, 4)
				.join("\n"),
		);
	process.exitCode = 1;
});
