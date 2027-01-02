/** Remembers when each official source last answered properly, so a feed that stops is noticed within days, not months. The database backup reports here too. */
import { db } from "../core/db.js";
import { setIngestCursor } from "./ingest-cursor.js";

const TITLES = {
  sec: "Filings stopped arriving: SEC (insiders and funds)",
  house: "Filings stopped arriving: House",
  senate: "Filings stopped arriving: Senate",
  executive: "Filings stopped arriving: White House",
  backup: "The daily database backup stopped",
} as const;
export type Source = keyof typeof TITLES;

const PIPELINE = "source-health";
const STOPPED_AFTER = "3 days";

/** Call only after an answer that could be read, never after an empty or refused one. */
export async function markSourceRead(source: Source): Promise<void> {
  await setIngestCursor(PIPELINE, source, new Date().toISOString());
}

/** What has not worked for three days. */
export async function stoppedSources(now = new Date()): Promise<{ title: string; since: Date }[]> {
  const rows = await db.queryApi<{ cursor_key: Source; at: string }>(
    `SELECT cursor_key, updated_at::text AS at FROM ingest_cursors WHERE pipeline = $1 AND updated_at < $2::timestamptz - interval '${STOPPED_AFTER}' ORDER BY updated_at`,
    [PIPELINE, now.toISOString()],
    8_000,
  );
  return rows.flatMap((r) => (TITLES[r.cursor_key] ? [{ title: TITLES[r.cursor_key], since: new Date(r.at) }] : []));
}
