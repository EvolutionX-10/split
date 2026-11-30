// One explicit reporting zone keeps server-rendered dates and chart days consistent.
export const REPORT_TIME_ZONE = "Asia/Kolkata";

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
	timeZone: REPORT_TIME_ZONE,
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});
export function reportDay(value: Date) {
	const parts = Object.fromEntries(dayFormatter.formatToParts(value).map(({ type, value }) => [type, value]));
	return `${parts.year}-${parts.month}-${parts.day}`;
}
export function formatReportDate(value: Date, options: Intl.DateTimeFormatOptions = {}) {
	return new Intl.DateTimeFormat("en-IN", {
		day: "numeric",
		month: "short",
		...options,
		timeZone: REPORT_TIME_ZONE,
	}).format(value);
}
// A chart day is a calendar label, not midnight in the viewer's timezone.
export function formatReportDay(day: string) {
	return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
		new Date(`${day}T12:00:00Z`),
	);
}
export function shiftDay(day: string, days: number) {
	const date = new Date(`${day}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}
export function shiftMonths(day: string, months: number) {
	const date = new Date(`${day}T12:00:00Z`);
	const wanted = date.getUTCDate();
	date.setUTCDate(1);
	date.setUTCMonth(date.getUTCMonth() + months);
	const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
	date.setUTCDate(Math.min(wanted, last));
	return date.toISOString().slice(0, 10);
}
export function localDateTime(value: Date) {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`;
}
export function parseLocalDateTime(value: string, original?: Date | null): Date | null {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null;
	// Preserve the untouched default instant, including milliseconds and the later DST fold.
	if (original && localDateTime(original) === value) return new Date(original);
	const date = new Date(value);
	// Date normalizes nonexistent DST hours and invalid calendar dates. Reject those.
	if (!Number.isFinite(date.getTime()) || localDateTime(date).slice(0, value.length) !== value) return null;
	return date;
}
