import "server-only";
import { adaptLedgerCommandV1 } from "@/lib/contracts/ledger-v1";
import { addExpenseForPrincipal, settleUpForPrincipal, type LedgerDependencies } from "@/lib/server/ledger-service";
import { requirePrincipal, type Principal } from "@/lib/server/principal";

// Future HTTP adapters must verify identity first and invalidate caches after this commits.
// This is intentionally not a Server Action or an unauthenticated native endpoint.
export async function executeLedgerCommandV1(principal: Principal, input: unknown, dependencies: LedgerDependencies) {
	requirePrincipal(principal);
	const command = adaptLedgerCommandV1(input);
	const saved =
		command.type === "add_expense"
			? await addExpenseForPrincipal(principal, command.payload, dependencies)
			: await settleUpForPrincipal(principal, command.payload, dependencies);
	return {
		acknowledgement: { version: 1 as const, status: "committed" as const, kind: command.type, id: saved.id },
		affectedGroupId: saved.groupId,
	};
}
