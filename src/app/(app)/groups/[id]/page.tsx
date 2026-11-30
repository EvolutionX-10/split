import { getGroupHomeAction } from "@/lib/actions/groups";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import BalanceCard from "@/components/balance-card";
import ExpenseHistory from "@/components/expense-history";
import { getExpenseHistoryAction } from "@/lib/actions/history";
import { DEFAULT_HISTORY_FILTERS, historyFiltersSchema, historyQuery } from "@/lib/history/filters";
import type { ExpenseHistoryPage } from "@/lib/server/expense-history";
import PendingMutations from "@/components/pending-mutations";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function GroupPage({ params, searchParams }: Props) {
	const { id } = await params;

	let data = await Promise.try(() => getGroupHomeAction(id)).catch(() => notFound());

	const { group, balances, currentUserId } = data;
	const parsed = historyFiltersSchema.safeParse(await searchParams);
	const filters = parsed.success ? parsed.data : DEFAULT_HISTORY_FILTERS;
	let history: ExpenseHistoryPage | null = null;
	let historyError = parsed.success ? undefined : parsed.error.issues[0].message;
	if (parsed.success) {
		try {
			history = await getExpenseHistoryAction(id, filters);
		} catch (error) {
			historyError =
				error instanceof Error && error.message.startsWith("This page link")
					? error.message
					: "Expense history could not load. Reconnect or reset filters and try again.";
		}
	}

	return (
		<div className="grid min-w-0 grid-cols-1 items-start gap-6 px-4 py-6 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
			{/* Balances */}
			{balances.length > 0 && (
				<aside aria-label="Balances" className="min-w-0 xl:col-start-2 xl:row-start-1">
					<h2 className="text-muted-foreground mb-3 text-xs font-medium tracking-widest uppercase">Balances</h2>
					<div className="flex flex-col gap-2">
						{balances.map((b) => (
							<BalanceCard key={b.userId} balance={b} groupId={group.id} currentUserId={currentUserId} />
						))}
					</div>
				</aside>
			)}

			{/* Expenses */}
			<section className="min-w-0 xl:col-start-1 xl:row-start-1">
				<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-muted-foreground text-xs font-medium tracking-widest uppercase">Expenses</h2>
					<Button asChild className="min-h-11 bg-indigo-500 text-white hover:bg-indigo-600">
						<Link href={`/expenses/new?groupId=${group.id}`}>
							<Plus size={18} />
							Add expense
						</Link>
					</Button>
				</div>
				<PendingMutations groupId={group.id} />
				<ExpenseHistory
					key={historyQuery(filters, filters.cursor)}
					groupId={id}
					currentUserId={currentUserId}
					page={history}
					filters={filters}
					error={historyError}
				/>
			</section>
		</div>
	);
}
