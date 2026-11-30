import { getGroupHomeAction } from "@/lib/actions/groups";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import BalanceCard from "@/components/balance-card";
import ExpenseItem from "@/components/expense-item";
import PendingMutations from "@/components/pending-mutations";

type Props = { params: Promise<{ id: string }> };

export default async function GroupPage({ params }: Props) {
	const { id } = await params;

	let data = await Promise.try(() => getGroupHomeAction(id)).catch(() => notFound());

	const { group, balances, expenses, currentUserId } = data;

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
				{expenses.length === 0 ? (
					<div className="flex flex-col items-center gap-3 py-16 text-center">
						<p className="font-medium">No expenses yet</p>
						<p className="text-muted-foreground text-sm">Add an expense to start your first split.</p>
					</div>
				) : (
					<div className="flex flex-col gap-2">
						{expenses.map((e) => (
							<ExpenseItem key={e.id} expense={e} currentUserId={currentUserId} />
						))}
					</div>
				)}
			</section>
		</div>
	);
}
