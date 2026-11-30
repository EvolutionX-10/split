import "server-only";
import { z } from "zod";
import { userIdSchema } from "@/lib/validation/ledger";

// An internal account ID resolved by a trusted session/token adapter, never a request body.
// This structure is not proof of authentication and must not be exposed as a public action.
const principalSchema = z.strictObject({ userId: userIdSchema });
export type Principal = Readonly<z.infer<typeof principalSchema>>;
export function requirePrincipal(principal: Principal) {
	const result = principalSchema.safeParse(principal);
	if (!result.success) throw new Error("Unauthorized");
	return result.data;
}
