import { createAuthClient } from "better-auth/client";
import { passkeyClient } from "@better-auth/passkey/client";

// Bundled only into the loopback experiment page, never the shipping application.
const proofClient = createAuthClient({ plugins: [passkeyClient()] });

declare global {
	interface Window {
		proofClient: typeof proofClient;
	}
}

window.proofClient = proofClient;
