export const MAX_MONEY_MINOR = 9_999_999_999;

function hundredths(value: string) {
	const [whole, fraction = ""] = value.split(".");
	return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

// Parse decimal text directly; multiplying a binary float by 100 can lose a paise.
export function parseMoney(value: string): number | null {
	return /^\d{1,8}(\.\d{1,2})?$/.test(value) ? hundredths(value) : null;
}

export function parsePercentage(value: string): number | null {
	if (!/^\d{1,3}(\.\d{1,2})?$/.test(value)) return null;
	const basisPoints = hundredths(value);
	return basisPoints <= 10_000 ? basisPoints : null;
}

// Also supports signed differences and bounded sums when showing allocation feedback.
export function formatMoney(minor: number) {
	if (!Number.isSafeInteger(minor)) throw new Error("Money must be a safe integer in minor units");
	const absolute = Math.abs(minor);
	return `${minor < 0 ? "-" : ""}${Math.floor(absolute / 100)}.${String(absolute % 100).padStart(2, "0")}`;
}

// SQL numeric aggregates can exceed an individual expense's numeric(10, 2) bound.
export function parseLedgerTotal(value: string) {
	if (!/^-?\d+(\.\d{1,2})?$/.test(value)) throw new Error("Invalid ledger total");
	const negative = value.startsWith("-");
	const [whole, fraction = ""] = (negative ? value.slice(1) : value).split(".");
	// Parse integer digits once, avoiding multiplication of a binary decimal float.
	const result = Number(`${negative ? "-" : ""}${whole}${fraction.padEnd(2, "0")}`);
	if (!Number.isSafeInteger(result)) throw new Error("Ledger total exceeds safe integer precision");
	return result;
}
export function addMoney(a: number, b: number) {
	const sum = a + b;
	if (!Number.isSafeInteger(sum)) throw new Error("Ledger total exceeds safe integer precision");
	return sum;
}
