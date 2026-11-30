"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import ExpenseItem from "@/components/expense-item";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORIES } from "@/lib/constants";
import { REPORT_TIME_ZONE } from "@/lib/dates";
import {
	DEFAULT_HISTORY_FILTERS,
	filterLoadedExpenses,
	historyFiltersSchema,
	historyQuery,
	type HistoryFilters,
} from "@/lib/history/filters";
import type { ExpenseHistoryPage } from "@/lib/server/expense-history";

export default function ExpenseHistory({
	groupId,
	currentUserId,
	page,
	filters,
	error: initialError,
}: {
	groupId: string;
	currentUserId: string;
	page: ExpenseHistoryPage | null;
	filters: HistoryFilters;
	error?: string;
}) {
	const [online, setOnline] = useState(true);
	const [local, setLocal] = useState<HistoryFilters | null>(null);
	const [error, setError] = useState(initialError ?? "");
	const [loading, setLoading] = useState(false);
	useEffect(() => {
		const update = () => setOnline(navigator.onLine);
		update();
		window.addEventListener("online", update);
		window.addEventListener("offline", update);
		return () => {
			window.removeEventListener("online", update);
			window.removeEventListener("offline", update);
		};
	}, []);
	const base = `/groups/${groupId}`;
	const rows = local ? filterLoadedExpenses(page?.rows ?? [], local) : (page?.rows ?? []);
	const url = (cursor?: string) => {
		const q = historyQuery(filters, cursor);
		return base + (q ? `?${q}` : "");
	};
	function submit(event: React.FormEvent<HTMLFormElement>) {
		const data = Object.fromEntries(new FormData(event.currentTarget));
		const parsed = historyFiltersSchema.safeParse(data);
		if (!parsed.success) {
			event.preventDefault();
			setError(parsed.error.issues[0].message);
			return;
		}
		if (!navigator.onLine) {
			event.preventDefault();
			setLocal(parsed.data);
			setError("");
			return;
		}
		setLoading(true);
	}
	const selectClass = "bg-input/50 h-11 min-w-0 w-full rounded-xl border px-3 text-sm";
	return (
		<div className="space-y-4">
			<form
				action={base}
				method="get"
				onSubmit={submit}
				aria-label="Expense filters"
				className="space-y-4 rounded-2xl border p-4"
			>
				<div className="space-y-2">
					<Label htmlFor="history-q">Search descriptions</Label>
					<Input
						id="history-q"
						name="q"
						type="search"
						maxLength={100}
						defaultValue={filters.q}
						placeholder="Dinner, tickets…"
						className="min-h-11"
					/>
				</div>
				<details
					open={
						!!(
							filters.category ||
							filters.payer ||
							filters.from ||
							filters.to ||
							filters.min ||
							filters.max ||
							filters.sort !== "newest"
						)
					}
					className="space-y-4"
				>
					<summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Filters and sorting</summary>
					<div className="grid grid-cols-1 gap-4 min-[440px]:grid-cols-2">
						<div className="space-y-2">
							<Label htmlFor="history-category">Category</Label>
							<select
								id="history-category"
								name="category"
								defaultValue={filters.category ?? ""}
								className={selectClass}
							>
								<option value="">All categories</option>
								{CATEGORIES.map((c) => (
									<option key={c.value} value={c.value}>
										{c.label}
									</option>
								))}
							</select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="history-payer">Paid by</Label>
							<select id="history-payer" name="payer" defaultValue={filters.payer ?? ""} className={selectClass}>
								<option value="">All payers</option>
								{filters.payer && !page?.payers.some((p) => p.id === filters.payer) && (
									<option value={filters.payer}>Selected payer (not in this history)</option>
								)}
								{page?.payers.map((p) => (
									<option key={p.id} value={p.id}>
										{p.id === currentUserId ? "You" : (p.name ?? "Unknown member")}
									</option>
								))}
							</select>
						</div>
						<div className="space-y-2">
							<Label htmlFor="history-from">From date</Label>
							<Input id="history-from" name="from" type="date" defaultValue={filters.from} className="min-h-11" />
						</div>
						<div className="space-y-2">
							<Label htmlFor="history-to">Through date</Label>
							<Input id="history-to" name="to" type="date" defaultValue={filters.to} className="min-h-11" />
						</div>
						<div className="space-y-2">
							<Label htmlFor="history-min">Minimum amount (₹)</Label>
							<Input
								id="history-min"
								name="min"
								type="number"
								inputMode="decimal"
								min="0"
								max="99999999.99"
								step="0.01"
								defaultValue={filters.min}
								className="min-h-11"
							/>
						</div>
						<div className="space-y-2">
							<Label htmlFor="history-max">Maximum amount (₹)</Label>
							<Input
								id="history-max"
								name="max"
								type="number"
								inputMode="decimal"
								min="0"
								max="99999999.99"
								step="0.01"
								defaultValue={filters.max}
								className="min-h-11"
							/>
						</div>
					</div>
					<div className="space-y-2">
						<Label htmlFor="history-sort">Sort expenses</Label>
						<select id="history-sort" name="sort" defaultValue={filters.sort} className={selectClass}>
							<option value="newest">Newest first</option>
							<option value="oldest">Oldest first</option>
							<option value="highest">Highest amount</option>
							<option value="lowest">Lowest amount</option>
						</select>
					</div>
				</details>
				<p className="text-muted-foreground text-sm">
					Dates use {REPORT_TIME_ZONE}. Filters affect expenses; balances cover the full group ledger.
				</p>
				{error && (
					<p role="alert" className="text-destructive text-sm">
						{error}
					</p>
				)}
				<div className="flex flex-wrap gap-3">
					<Button type="submit" disabled={loading} className="min-h-11">
						{loading ? "Searching…" : "Apply filters"}
					</Button>
					<Button
						type="button"
						variant="outline"
						className="min-h-11"
						onClick={(event) => {
							if (!navigator.onLine) {
								event.currentTarget.form
									?.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input,select")
									.forEach((field) => {
										field.value = field.name === "sort" ? "newest" : "";
									});
								setLocal(DEFAULT_HISTORY_FILTERS);
								setError("");
							} else window.location.assign(base);
						}}
					>
						Reset filters
					</Button>
				</div>
			</form>
			{(!online || local) && (
				<p role="status" className="rounded-xl border border-amber-500/40 p-3 text-sm">
					{online ? "Showing a local search." : "Offline."} Searching only the {page?.rows.length ?? 0} expenses loaded
					on this page. Apply filters while online to search the full history.
				</p>
			)}
			{!initialError && (
				<p role="status" className="text-muted-foreground text-sm">
					{local
						? `${rows.length} ${rows.length === 1 ? "match" : "matches"} among loaded expenses`
						: !online
							? `${rows.length} loaded expenses`
							: `Showing ${rows.length} of ${page?.total ?? 0} matching expenses`}
				</p>
			)}
			{initialError ? (
				<p>
					<Link href={url()} className="underline">
						Return to the first page with these filters
					</Link>
					, or reset filters.
				</p>
			) : rows.length === 0 ? (
				<div className="rounded-xl border border-dashed p-8 text-center">
					<p className="font-medium">No matching expenses</p>
					<p className="text-muted-foreground mt-2 text-sm">Try a different description or reset the filters.</p>
				</div>
			) : (
				<div className="space-y-2">
					{rows.map((row) => (
						<ExpenseItem key={row.id} expense={row} currentUserId={currentUserId} />
					))}
				</div>
			)}
			{page && (
				<nav aria-label="Expense pages" className="flex flex-wrap items-center gap-3">
					{!online || local ? (
						<span className="text-muted-foreground text-sm">Reconnect to browse more pages.</span>
					) : (
						<>
							{page.previous && (
								<Button asChild variant="outline" className="min-h-11">
									<Link prefetch={false} href={url(page.previous)}>
										Previous page
									</Link>
								</Button>
							)}
							{page.next && (
								<Button asChild variant="outline" className="min-h-11">
									<Link prefetch={false} href={url(page.next)}>
										Next page
									</Link>
								</Button>
							)}
							{filters.cursor && (
								<Link prefetch={false} href={url()} className="inline-flex min-h-11 items-center underline">
									First page
								</Link>
							)}
						</>
					)}
				</nav>
			)}
		</div>
	);
}
