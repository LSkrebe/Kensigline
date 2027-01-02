/**
 * Queue the past filings of chosen investors. Use it after adding someone to the catalog.
 *   node dist/scripts/load-investor-history.js --from=2021-01-01 --ids=jeff-bezos,tci-fund
 */
import "../load-env.js";
import { entriesOf, SEC_FORMS } from "../explore/curated-deep-targets.js";
import { queueFilings } from "../explore/tracked-catchup.js";
import { discoverExecutive, discoverHouse, discoverSenate } from "../investigate/politicians/discover.js";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const from = arg("from") ?? "";
const ids = (arg("ids") ?? "").split(",").filter(Boolean);
if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new Error("--from=YYYY-MM-DD is required");

for (const mode of Object.keys(SEC_FORMS) as (keyof typeof SEC_FORMS)[]) {
  const entries = entriesOf(mode).filter((e) => !ids.length || ids.includes(e.id));
  const { queued, failed } = await queueFilings(entries, mode, from);
  console.log(`[history] ${mode}: ${entries.length} investors, ${queued} filings queued${failed.length ? `, failed: ${failed.join(", ")}` : ""}`);
}
if (!ids.length || entriesOf("politicians").some((e) => ids.includes(e.id))) {
  // These lists hold everyone at once, and only what we do not have yet is queued.
  const years = Array.from({ length: new Date().getUTCFullYear() - Number(from.slice(0, 4)) + 1 }, (_, i) => Number(from.slice(0, 4)) + i);
  for (const [name, run] of [["house", () => discoverHouse(years)], ["senate", discoverSenate], ["white house", discoverExecutive]] as const) {
    console.log(`[history] ${name}: ${await run().catch((e) => `failed, ${e instanceof Error ? e.message : e}`)} reports queued`);
  }
}
process.exit(0);
