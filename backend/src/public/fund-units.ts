/** Since 2023 a 13F states values in dollars, but some funds still write thousands. Their own share counts give it away. */
import { db } from "../core/db.js";
import { unitScale } from "./unit-scale.js";

const TTL_MS = 15 * 60_000;
let cached: { at: number; scales: Promise<Map<string, number>> } | null = null;

/** One fund's report for one quarter. Each of its lines can be stored as a filing of its own, so a filing id is not enough. */
export const reportKey = (filerId: string, day: string) => `${filerId}:${day}`;

/** Only the reports whose values need correcting. */
export function fundScales(filerIds: string[]): Promise<Map<string, number>> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.scales;
  const scales = db
    .queryApi<{ id: string; day: string; median: number | null; lines: number }>(
      `SELECT filer_id::text AS id, transaction_at::date::text AS day, percentile_cont(0.5) WITHIN GROUP (ORDER BY amount_usd / shares)::float8 AS median, count(*)::int AS lines
       FROM institution_transactions
       WHERE filer_id = ANY($1::uuid[]) AND shares > 0 AND amount_usd > 0 AND data_quality_version >= 1 AND coalesce(instrument_type, 'shares') = 'shares'
       GROUP BY 1, 2`,
      [filerIds],
      30_000,
    )
    .then((rows) => new Map(rows.map((r) => [reportKey(r.id, r.day), unitScale(r.median, r.lines)] as const).filter(([, scale]) => scale !== 1)));
  cached = { at: Date.now(), scales };
  scales.catch(() => (cached = null));
  return scales;
}
