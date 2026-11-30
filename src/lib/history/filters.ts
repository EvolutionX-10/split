import { z } from "zod";
import { CATEGORY_ICONS } from "@/lib/constants";
import { formatMoney, parseMoney } from "@/lib/ledger/money";
import { reportDay } from "@/lib/dates";

export const HISTORY_PAGE_SIZE = 50;
export const HISTORY_SORTS = ["newest", "oldest", "highest", "lowest"] as const;
const optional = <T extends z.ZodType>(schema: T) =>
	z.preprocess((value) => (value === "" ? undefined : value), schema.optional());
const day = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.refine((value) => {
		const date = new Date(value + "T12:00:00Z");
		return value >= "1000-01-01" && Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
	}, "Use a valid calendar date");
const amount = z
	.string()
	.refine((value) => parseMoney(value) !== null, "Use an amount from 0 to 99,999,999.99 with up to two decimals")
	.transform((value) => formatMoney(parseMoney(value)!));
export const historyFiltersSchema = z
	.object({
		q: z.string().trim().max(100).default(""),
		category: optional(
			z.enum(Object.keys(CATEGORY_ICONS) as [keyof typeof CATEGORY_ICONS, ...(keyof typeof CATEGORY_ICONS)[]]),
		),
		payer: optional(z.string().min(1).max(255)),
		from: optional(day),
		to: optional(day),
		min: optional(amount),
		max: optional(amount),
		sort: z.enum(HISTORY_SORTS).default("newest"),
		cursor: optional(z.string().min(1).max(1800)),
	})
	.superRefine((value, ctx) => {
		if (value.from && value.to && value.from > value.to)
			ctx.addIssue({ code: "custom", path: ["to"], message: "End date must be on or after start date" });
		if (value.min && value.max && parseMoney(value.min)! > parseMoney(value.max)!)
			ctx.addIssue({ code: "custom", path: ["max"], message: "Maximum must be at least the minimum" });
	});
export type HistoryFilters = z.infer<typeof historyFiltersSchema>;
export type ExpenseListItem = {
	id: string;
	description: string;
	amount: string;
	category: keyof typeof CATEGORY_ICONS;
	expenseDate: Date;
	paidById: string;
	paidByName: string | null;
	paidByImage: string | null;
};
export const DEFAULT_HISTORY_FILTERS: HistoryFilters = { q: "", sort: "newest" };
export function historyQuery(filters: HistoryFilters, cursor?: string) {
	const params = new URLSearchParams();
	for (const key of ["q", "category", "payer", "from", "to", "min", "max", "sort"] as const) {
		const value = filters[key];
		if (value && !(key === "sort" && value === "newest")) params.set(key, value);
	}
	if (cursor) params.set("cursor", cursor);
	return params.toString();
}
// Local search is deliberately limited to this account's currently loaded page.
export function filterLoadedExpenses(rows: ExpenseListItem[], filters: HistoryFilters) {
	const result = rows.filter((row) => {
		const date = reportDay(new Date(row.expenseDate));
		const minor = parseMoney(row.amount)!;
		return (
			row.description.toLowerCase().includes(filters.q.toLowerCase()) &&
			(!filters.category || row.category === filters.category) &&
			(!filters.payer || row.paidById === filters.payer) &&
			(!filters.from || date >= filters.from) &&
			(!filters.to || date <= filters.to) &&
			(!filters.min || minor >= parseMoney(filters.min)!) &&
			(!filters.max || minor <= parseMoney(filters.max)!)
		);
	});
	const asc = filters.sort === "oldest" || filters.sort === "lowest";
	return result.sort((a, b) => {
		const delta =
			filters.sort === "highest" || filters.sort === "lowest"
				? parseMoney(a.amount)! - parseMoney(b.amount)!
				: new Date(a.expenseDate).getTime() - new Date(b.expenseDate).getTime();
		return (asc ? 1 : -1) * (delta || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	});
}
