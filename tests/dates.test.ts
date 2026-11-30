import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { reportDay, formatReportDate, formatReportDay } from "@/lib/dates";

const modulePath = new URL("../src/lib/dates.ts", import.meta.url).pathname;
function probe(zone: string) {
	const result = spawnSync(
		process.execPath,
		[
			"--eval",
			`
		import { localDateTime, parseLocalDateTime, reportDay } from ${JSON.stringify(modulePath)};
		const dates = ["2026-11-30T20:00:01Z", "2026-03-08T06:59:59Z", "2026-03-08T07:00:00Z", "2026-11-01T05:30:00Z", "2026-07-01T12:34:56Z"];
		console.log(JSON.stringify({ values: dates.map(value => { const date=new Date(value); const local=localDateTime(date); return {local,instant:parseLocalDateTime(local)?.toISOString(),day:reportDay(date)}; }), lateDefault:parseLocalDateTime(localDateTime(new Date("2026-11-01T06:30:00.123Z")),new Date("2026-11-01T06:30:00.123Z"))?.toISOString(), gap:parseLocalDateTime("2026-03-08T02:30:00")?.toISOString()??null, fold:parseLocalDateTime("2026-11-01T01:30:00")?.toISOString(), invalid:["", "2026-02-30T12:00:00", "2026-13-01T00:00:00", "2026-01-01T25:00:00"].map(value=>parseLocalDateTime(value)) }));
	`,
		],
		{ env: { ...process.env, TZ: zone }, encoding: "utf8" },
	);
	if (result.status !== 0) throw new Error(result.stderr);
	return JSON.parse(result.stdout);
}
test("Kolkata local input round-trips without applying the offset twice", () => {
	const r = probe("Asia/Kolkata");
	expect(r.values[0]).toEqual({ local: "2026-12-01T01:30:01", instant: "2026-11-30T20:00:01.000Z", day: "2026-12-01" });
	expect(r.invalid).toEqual([null, null, null, null]);
});
test("New York winter, summer, DST gap and repeated hour have explicit behavior", () => {
	const r = probe("America/New_York");
	expect(r.values[0].local).toBe("2026-11-30T15:00:01");
	expect(r.values[1].local).toBe("2026-03-08T01:59:59");
	expect(r.values[2].local).toBe("2026-03-08T03:00:00");
	expect(r.values[4].local).toBe("2026-07-01T08:34:56");
	expect(r.values[4].instant).toBe("2026-07-01T12:34:56.000Z");
	expect(r.gap).toBeNull();
	expect(r.fold).toBe("2026-11-01T05:30:00.000Z");
	expect(r.lateDefault).toBe("2026-11-01T06:30:00.123Z");
	expect(r.invalid).toEqual([null, null, null, null]);
});
test("report dates are independent of server/browser timezone and date-only labels cannot shift", () => {
	expect(reportDay(new Date("2026-11-30T18:29:59Z"))).toBe("2026-11-30");
	expect(reportDay(new Date("2026-11-30T18:30:00Z"))).toBe("2026-12-01");
	expect(formatReportDate(new Date("2026-11-30T20:00:00Z"))).toBe("1 Dec");
	expect(formatReportDay("2026-12-01")).toBe("1 Dec 2026");
});
