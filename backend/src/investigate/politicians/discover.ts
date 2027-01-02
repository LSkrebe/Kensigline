/** Finds the stock reports of the politicians we track. Each source is asked only as often as it can change. */
import { db } from "../../core/db.js";
import { listHousePtrPdfsWithRetry } from "../../core/house.js";
import { listOge278tPdfs } from "../../core/oge.js";
import { loadSenateReports } from "../../core/senate.js";
import { entriesOf, searchName } from "../../explore/curated-deep-targets.js";
import { trackedPolitician } from "../../explore/watchlist-catalog.js";
import { markSourceRead } from "../../shared/source-health.js";

/** What a report is marked with when its filer was not on our list. Adding the person later brings it back. */
export const NOT_TRACKED = "skipped_outside_tracked_universe";

type PtrSource = "house_ptr" | "senate_ptr" | "oge_278t";

/** Queue the reports we do not have yet. Paper ones, with seven-digit numbers, are slow to read and wait for the rest. Returns how many were new. */
export async function queueReports(source: PtrSource, urls: string[]): Promise<number> {
  if (!urls.length) return 0;
  const rows = await db.query<{ id: string }>(
    `INSERT INTO document_queue AS q (url, source_type, status, priority, updated_at)
     SELECT u, $2, 'ready_to_parse', CASE WHEN u ~ '/[89][0-9]{6}[.]pdf$' THEN 1 ELSE 5 END, now() FROM unnest($1::text[]) AS u
     WHERE NOT EXISTS (SELECT 1 FROM filings f WHERE f.url = u)
     ON CONFLICT (url, source_type) DO UPDATE
       SET status = 'ready_to_parse', attempts = 0, last_error = NULL, next_attempt_at = NULL, updated_at = now()
       WHERE q.status = 'dead' AND q.last_error = $3
     RETURNING id`,
    [[...new Set(urls)], source, NOT_TRACKED],
  );
  return rows.length;
}

export async function discoverHouse(years: number[]): Promise<number> {
  const lists = await Promise.all(years.map((filingYear) => listHousePtrPdfsWithRetry({ filingYear })));
  // A new year starts empty, so judge the answer by all the years together.
  if (!lists.some((l) => l.length)) throw new Error("house_list_empty");
  const queued = await queueReports("house_ptr", lists.flat().filter((r) => trackedPolitician(r.name)).map((r) => r.pdf_url));
  await markSourceRead("house");
  return queued;
}

export async function discoverSenate(): Promise<number> {
  const { reports, disputed, upToDate } = await loadSenateReports();
  if (disputed.length) console.warn(`[senate] copies disagree, not used: ${disputed.join(", ")}`);
  const queued = await queueReports("senate_ptr", reports.filter((r) => trackedPolitician(r.name)).map((r) => r.url));
  if (upToDate) await markSourceRead("senate");
  return queued;
}

/** Any of them can join the administration, as Markwayne Mullin did, so ask about everyone. */
export async function discoverExecutive(): Promise<number> {
  const urls: string[] = [];
  for (const entry of entriesOf("politicians")) {
    const rows = await listOge278tPdfs(searchName(entry));
    urls.push(...rows.filter((r) => trackedPolitician(r.name)).map((r) => r.pdf_url));
  }
  const queued = await queueReports("oge_278t", urls);
  await markSourceRead("executive");
  return queued;
}
