import type pg from "pg";
import { isPlaceholderInvestorName } from "../research/market/tracked-investors-filter.js";
import { mapPoolLimit, prepareMaintenanceClient } from "./lib/maintenance-db.js";

export type RelabelOpts = {
  dryRun?: boolean;
  /** Parallel filer relabels (default 3). */
  parallelism?: number;
};

/** The same rule as for a new 13F: compare with the fund's previous full report, and any amendment to it. */
function relabelActivityCte(filerIdParam = "$1::uuid"): string {
  return `
    WITH mine AS MATERIALIZED (
      SELECT t.id, t.issuer_id, t.shares, t.activity, t.transaction_at AS day, d.form, coalesce(d.filed_at, d.parsed_at) AS filed
      FROM institution_transactions t JOIN filings d ON d.id = t.filing_id
      WHERE t.filer_id = ${filerIdParam} AND t.data_quality_version >= 1
    ),
    latest AS MATERIALIZED (
      SELECT DISTINCT ON (issuer_id, day) issuer_id, day, shares FROM mine ORDER BY issuer_id, day, filed DESC
    ),
    days AS MATERIALIZED (SELECT day, bool_or(form = '13F') AS complete FROM mine GROUP BY day),
    quarters AS MATERIALIZED (
      SELECT q.day, (SELECT max(p.day) FROM days p WHERE p.complete AND p.day < q.day) AS base, q.day = (SELECT min(day) FROM days) AS first
      FROM days q
    ),
    next_activity AS (
      SELECT
        m.id,
        CASE
          WHEN q.first THEN 'Held'
          -- A quarter is missing in between, so nobody can say what changed.
          WHEN q.base IS NULL OR q.base < m.day - interval '100 days' THEN m.activity
          WHEN prior.shares IS NULL OR NOT (prior.shares > 0) THEN 'New position'
          WHEN m.shares IS NULL OR NOT (m.shares > 0) THEN 'New position'
          WHEN m.shares > prior.shares THEN 'Increased stake'
          WHEN m.shares < prior.shares THEN 'Reduced stake'
          ELSE 'Held'
        END AS computed
      FROM mine m JOIN quarters q ON q.day = m.day
        LEFT JOIN LATERAL (
          SELECT l.shares FROM latest l WHERE l.issuer_id = m.issuer_id AND l.day >= q.base AND l.day < m.day ORDER BY l.day DESC LIMIT 1
        ) prior ON true
    )
  `;
}

/** One windowed pass per filer (all issuers) instead of one query per issuer. */
async function backfillFilerAllIssuers(
  client: pg.PoolClient,
  filerId: string,
  dryRun: boolean,
): Promise<number> {
  if (dryRun) {
    const preview = await client.query<{ n: string }>(
      `
      ${relabelActivityCte()}
      SELECT count(*)::text AS n
      FROM institution_transactions t
      JOIN next_activity n ON n.id = t.id
      WHERE t.activity IS DISTINCT FROM n.computed
      `,
      [filerId],
    );
    return Number(preview.rows[0]?.n ?? 0);
  }

  const res = await client.query<{ id: string }>(
    `
    ${relabelActivityCte()}
    UPDATE institution_transactions t
    SET activity = n.computed
    FROM next_activity n
    WHERE t.id = n.id
      AND t.activity IS DISTINCT FROM n.computed
    RETURNING t.id
    `,
    [filerId],
  );
  return res.rowCount ?? 0;
}

export async function relabelInstitutionActivities(
  pool: pg.Pool,
  coordinator: pg.PoolClient,
  opts: RelabelOpts,
): Promise<{ filersTouched: number; updatedRows: number }> {
  const dryRun = opts.dryRun === true;
  const filerParallelism = Math.min(4, Math.max(1, opts.parallelism ?? 3));

  const filersRes = await coordinator.query<{ id: string; name: string }>(
    `
    SELECT id::text AS id, display_name AS name
    FROM filers
    WHERE filer_type = 'institution'::filer_type
    ORDER BY display_name
    `,
  );

  const realFilers = filersRes.rows.filter((f) => !isPlaceholderInvestorName(f.name));

  console.log(
    `[relabel] filers=${realFilers.length} skipped_placeholders=${filersRes.rows.length - realFilers.length} filerParallelism=${filerParallelism} mode=per_filer dryRun=${dryRun}`,
  );

  let filersTouched = 0;
  let total = 0;

  const counts = await mapPoolLimit(realFilers, filerParallelism, async (filer, index) => {
    const client = await pool.connect();
    try {
      await prepareMaintenanceClient(client);
      const filerTotal = await backfillFilerAllIssuers(client, filer.id, dryRun);
      if (filerTotal > 0) {
        console.log(`[relabel] ${filer.name}: updated=${filerTotal}`);
      }
      if ((index + 1) % 50 === 0 || index + 1 === realFilers.length) {
        console.log(`[relabel] progress ${index + 1}/${realFilers.length}`);
      }
      return filerTotal;
    } finally {
      client.release();
    }
  });

  for (const filerTotal of counts) {
    if (filerTotal > 0) {
      filersTouched += 1;
      total += filerTotal;
    }
  }

  return { filersTouched, updatedRows: total };
}
