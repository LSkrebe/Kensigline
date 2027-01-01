/** Since 2023 a 13F states values in dollars, but some funds still write thousands. Their own share counts give it away. */
import { db } from "../core/db.js";
import { unitScale } from "./unit-scale.js";

const TTL_MS = 15 * 60_000;
let cached: { at: number; scales: Promise<Map<string, number>> } | null = null;

/** Only the filings whose values need correcting, by filing id. */
export function fundScales(filerIds: string[]): Promise<Map<string, number>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.scales;
  const scales = db
    .queryApi<{ id: string; median: number | null; lines: number }>(
      `SELECT filing_id::text AS id, percentile_cont(0.5) WITHIN GROUP (ORDER BY amount_usd / shares)::float8 AS median, count(*)::int AS lines
       FROM institution_transactions
       WHERE filer_id = ANY($1::uuid[]) AND shares > 0 AND amount_usd > 0 AND coalesce(instrument_type, 'shares') = 'shares'
       GROUP BY filing_id`,
      [filerIds],
      30_000,
    )
    .then((rows) => new Map(rows.map((r) => [r.id, unitScale(r.median, r.lines)] as const).filter(([, scale]) => scale !== 1)));
  cached = { at: Date.now(), scales };
  scales.catch(() => (cached = null));
  return scales;
}
