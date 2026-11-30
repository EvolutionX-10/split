import "server-only";
import { auth } from "@/auth";
import { requirePrincipal } from "@/lib/server/principal";

export async function requireWebPrincipal() {
	const session = await auth();
	return requirePrincipal({ userId: session?.user?.id ?? "" });
}
