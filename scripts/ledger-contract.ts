import { z } from "zod";
import { ledgerCommandV1Schema } from "../src/lib/contracts/ledger-v1";

const path = new URL("../contracts/ledger-command-v1.schema.json", import.meta.url);
const contract = {
	...z.toJSONSchema(ledgerCommandV1Schema, { target: "draft-2020-12" }),
	title: "Split ledger command v1 (draft)",
	$comment:
		"Shape only. Domain validation additionally checks calendar instants, totals and unique participants; services enforce live identity/membership. No HTTP endpoint or native token verifier is published yet.",
};
const expected = JSON.stringify(contract, null, "\t") + "\n";
if (process.argv.includes("--write")) {
	await Bun.write(path, expected);
	console.log("Wrote draft ledger command schema");
} else {
	const actual = await Bun.file(path).text();
	if (JSON.stringify(JSON.parse(actual)) !== JSON.stringify(contract))
		throw new Error("Ledger command schema drifted. Run bun scripts/ledger-contract.ts --write and review it.");
	console.log("Draft ledger command schema matches the runtime validator");
}
