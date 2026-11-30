import { access, constants } from "node:fs/promises";
import { chromium } from "playwright-core";

async function executable(path: string | null | undefined) {
	if (!path) return false;
	try {
		await access(path, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}
export async function selectChromium() {
	const configured = process.env.AUTH_PROOF_CHROMIUM;
	if (configured) {
		if (!(await executable(configured))) throw new Error("Configured proof Chromium is not executable");
		return configured;
	}
	for (const path of [
		chromium.executablePath(),
		Bun.which("chromium"),
		Bun.which("chromium-browser"),
		Bun.which("google-chrome"),
		Bun.which("google-chrome-stable"),
	])
		if (path && (await executable(path))) return path;
	return undefined;
}
if (import.meta.main) {
	let path = await selectChromium();
	if (!path) {
		// Install the locked Playwright browser only; never invoke sudo/su or apt here.
		const child = Bun.spawn(
			[
				Bun.which("node") ?? process.execPath,
				new URL("node_modules/playwright-core/cli.js", import.meta.url).pathname,
				"install",
				"chromium",
			],
			{ stdout: "inherit", stderr: "inherit" },
		);
		if ((await child.exited) !== 0)
			throw new Error("Install Chromium or set AUTH_PROOF_CHROMIUM to an available executable");
		path = await selectChromium();
	}
	if (!path) throw new Error("No proof Chromium found");
	const browser = await chromium.launch({ headless: true, executablePath: path });
	try {
		console.log("Proof Chromium ready: " + browser.version());
	} finally {
		await browser.close();
	}
}
