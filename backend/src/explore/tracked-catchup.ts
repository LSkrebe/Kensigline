/**
 * Asks the SEC once a day what each tracked insider and fund has filed, and queues whatever we missed.
 * The live feeds show only the newest filings of everyone. A person's own list also has filings about other companies.
 */
import { enqueueFilerHistory } from "../core/sec.js";
import { db } from "../core/db.js";
import { getIngestCursor, setIngestCursor } from "../shared/ingest-cursor.js";
import { QUEUE_PRIORITY_LIVE_SEC } from "../shared/ingest-policy.js";
import { markSourceRead } from "../shared/source-health.js";
import { entriesOf, SEC_FORMS } from "./curated-deep-targets.js";
import type { ExploreWatchlistCatalogEntry } from "./watchlist-catalog.js";

const LOOKBACK_DAYS = 45;
const KEEP_REJECTED_DAYS = 30;
type SecMode = keyof typeof SEC_FORMS;

export async function queueFilings(entries: ExploreWatchlistCatalogEntry[], mode: SecMode, since: string): Promise<{ queued: number; failed: string[] }> {
  let queued = 0;
  const failed: string[] = [];
  for (const entry of entries) {
    for (const cik of entry.ciks ?? []) {
      try {
        const r = await enqueueFilerHistory({ cik, groups: SEC_FORMS[mode], since, priority: QUEUE_PRIORITY_LIVE_SEC });
        queued += r.enqueued;
        if (r.enqueued) console.log(`[catch-up] ${entry.id} found=${r.found} queued=${r.enqueued}`);
      } catch (e) {
        failed.push(entry.id);
        console.warn(`[catch-up] ${entry.id} failed`, e instanceof Error ? e.message : e);
      }
    }
  }
  return { queued, failed };
}

/** Runs at most once a day per kind, and tries again on the next round if anyone could not be read. */
export async function dailyCatchUp(mode: SecMode, now = new Date()): Promise<void> {
  const today = now.toISOString().slice(0, 10);
  if ((await getIngestCursor("sec-catch-up", mode)) === today) return;
  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000).toISOString().slice(0, 10);
  const { failed } = await queueFilings(entriesOf(mode), mode, since);
  if (failed.length) return;
  await setIngestCursor("sec-catch-up", mode, today);
  await markSourceRead("sec");
  if (mode === "insiders") await dropOldRejected();
}

/** Most of the queue is other people's filings, kept only so the live feed does not fetch them twice. A month is plenty. */
async function dropOldRejected(): Promise<void> {
  let dropped = 0;
  // In small steps, because the first time there are tens of thousands.
  for (let step = 0; step < 100; step++) {
    const rows = await db.query<{ id: string }>(
      `DELETE FROM document_queue WHERE id IN (
         SELECT id FROM document_queue
         WHERE status = 'dead' AND last_error = 'skipped_outside_tracked_universe' AND source_type LIKE 'sec\\_%'
           AND updated_at < now() - make_interval(days => $1) LIMIT 1000) RETURNING id`,
      [KEEP_REJECTED_DAYS],
    );
    dropped += rows.length;
    if (rows.length < 1000) break;
  }
  if (dropped) console.log(`[catch-up] dropped ${dropped} old rejected filings from the queue`);
}
