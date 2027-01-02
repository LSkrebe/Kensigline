import { db } from "./db.js";
import {
  acquireSecSlot,
  armSecBlockedUntil,
  releaseSecSlot,
  secCooldownRemainingMs,
} from "./sec-rate-gate.js";

export { secCooldownRemainingMs };

type EnqueueResult = {
  ticker: string;
  cik: string;
  found: number;
  enqueued: number;
  skipped_existing: number;
  queue_ids: string[];
};

type EnqueueLatestFilingsResult = {
  ticker: string;
  cik: string;
  forms: string[];
  found: number;
  enqueued: number;
  skipped_existing: number;
  queue_ids: string[];
};

type EnqueueGlobalResult = {
  days_back: number;
  found: number;
  enqueued: number;
  skipped_existing: number;
  queue_ids: string[];
};

type EnqueueCurrentFeedResult = {
  pages: number;
  found: number;
  enqueued: number;
  skipped_existing: number;
  queue_ids: string[];
};

function requireSecUserAgent() {
  const ua = String(process.env.SEC_USER_AGENT ?? "").trim();
  if (!ua) {
    throw new Error(
      "SEC_USER_AGENT is required (SEC requests require a descriptive User-Agent, e.g. 'Kensigline dev you@domain.com')",
    );
  }
  return ua;
}


/** Long pause after true rate limit (429) / bot ban — default 10m. */
function secRateLimitCooldownMs(): number {
  const raw = Number(process.env.SEC_RATE_LIMIT_COOLDOWN_MS ?? process.env.SEC_BLOCK_MS ?? 600_000);
  return Math.max(30_000, Math.min(900_000, Number.isFinite(raw) ? raw : 600_000));
}

/** Short pause after transient 403/5xx (not 503 — see secSoftBlock503Ms). */
function secTransientBlockMs(): number {
  const raw = Number(process.env.SEC_SOFT_BLOCK_MS ?? 15_000);
  return Math.max(5_000, Math.min(60_000, Number.isFinite(raw) ? raw : 15_000));
}

/** SEC 503 overload — shorter retry; still capped by SEC_MAX_RPS / MIN_INTERVAL globally. */
function secSoftBlock503Ms(): number {
  const raw = Number(process.env.SEC_SOFT_BLOCK_503_MS ?? 5_000);
  return Math.max(1_000, Math.min(60_000, Number.isFinite(raw) ? raw : 5_000));
}

function secSoftBlockMsForStatus(status: number): number {
  return status === 503 ? secSoftBlock503Ms() : secTransientBlockMs();
}

/** Bot / undeclared-tool block — same long cool-down as rate limit. */
function secBotBlockMs(): number {
  const raw = Number(process.env.SEC_BOT_BLOCK_MS ?? process.env.SEC_RATE_LIMIT_COOLDOWN_MS ?? 600_000);
  return Math.max(30_000, Math.min(900_000, Number.isFinite(raw) ? raw : 600_000));
}

function armSecCooldown(blockMs: number, reason: string, url?: string) {
  armSecBlockedUntil(Date.now() + blockMs);
  const mins = (blockMs / 60_000).toFixed(1);
  console.warn(
    `[sec] cooldown reason=${reason} ms=${blockMs} (~${mins}m)${url ? ` url=${url.slice(0, 120)}` : ""}`,
  );
}

function armSecSoftBlock(blockMs: number, reason: string, url?: string) {
  armSecBlockedUntil(Date.now() + blockMs);
  console.warn(
    `[sec] soft_block reason=${reason} ms=${blockMs}${url ? ` url=${url.slice(0, 120)}` : ""}`,
  );
}

function reactToSecHttpError(status: number, body: string, url: string) {
  if (status === 429 || looksLikeSecBotBlock(body)) {
    armSecCooldown(
      status === 429 ? secRateLimitCooldownMs() : secBotBlockMs(),
      status === 429 ? "rate_limit_429" : `http_${status}_bot`,
      url,
    );
    return;
  }
  if (status === 403 || status >= 500) {
    armSecSoftBlock(secSoftBlockMsForStatus(status), `http_${status}`, url);
  }
}

async function secRateLimit(): Promise<void> {
  await acquireSecSlot();
}

function looksLikeSecBotBlock(body: string) {
  const t = body.toLowerCase();
  return (
    t.includes("your request originates from an undeclared automated tool") ||
    (t.includes("undeclared automated tool") && t.includes("reference id"))
  );
}

function normalizeTicker(t: string) {
  return t.replace(/[^A-Za-z]/g, "").toUpperCase();
}

async function secFetchJson(url: string) {
  const ua = requireSecUserAgent();
  await secRateLimit();
  try {
    const timeoutMs = Math.max(3_000, Math.min(60_000, Number(process.env.SEC_FETCH_TIMEOUT_MS ?? 20_000) || 20_000));
    const res = await fetch(url, {
      headers: {
        "user-agent": ua,
        accept: "application/json",
        "accept-encoding": "gzip, deflate, br",
        connection: "keep-alive",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const ctype = String(res.headers.get("content-type") ?? "").toLowerCase();
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      reactToSecHttpError(res.status, txt, url);
      throw new Error(`sec_fetch_failed ${res.status} ${url} ${txt.slice(0, 200)}`);
    }
    if (!ctype.includes("application/json")) {
      const txt = await res.text().catch(() => "");
      if (looksLikeSecBotBlock(txt)) {
        armSecCooldown(secBotBlockMs(), "bot_block", url);
        throw new Error("sec_blocked_undeclared_automated_tool");
      }
      const trimmed = txt.trimStart();
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          return JSON.parse(txt);
        } catch {
          // fall through
        }
      }
      if (ctype.includes("text/html")) {
        armSecSoftBlock(secTransientBlockMs(), "html_body", url);
      }
      throw new Error(`sec_expected_json_got_${ctype || "unknown"}`);
    }
    return await res.json();
  } finally {
    releaseSecSlot();
  }
}

async function secFetchText(url: string) {
  const ua = requireSecUserAgent();
  await secRateLimit();
  try {
    const timeoutMs = Math.max(3_000, Math.min(60_000, Number(process.env.SEC_FETCH_TIMEOUT_MS ?? 20_000) || 20_000));
    const res = await fetch(url, {
      headers: {
        "user-agent": ua,
        accept: "*/*",
        "accept-encoding": "gzip, deflate, br",
        connection: "keep-alive",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      reactToSecHttpError(res.status, txt, url);
      throw new Error(`sec_fetch_failed ${res.status} ${url} ${txt.slice(0, 200)}`);
    }
    const txt = await res.text();
    if (looksLikeSecBotBlock(txt)) {
      armSecCooldown(secBotBlockMs(), "bot_block", url);
      throw new Error("sec_blocked_undeclared_automated_tool");
    }
    return txt;
  } finally {
    releaseSecSlot();
  }
}

// Expose the hardened SEC fetchers for other modules (company facts, etc.).
export async function fetchSecJson(url: string) {
  return await secFetchJson(url);
}

export type TickerSecBundle = {
  cik: string;
  facts: unknown;
  title?: string | null;
};

/** One SEC companyfacts fetch per ticker — shared by fundamentals, ownership, runway, mcap. */
export async function loadTickerSecBundle(tickerInput: string): Promise<TickerSecBundle | null> {
  const ticker = String(tickerInput ?? "").trim().toUpperCase();
  if (!ticker) return null;
  try {
    const { cik, title } = await resolveCikForTicker(ticker);
    const facts = await fetchSecJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`);
    return { cik, facts, title: title ?? null };
  } catch {
    return null;
  }
}

export async function fetchSecText(url: string) {
  return await secFetchText(url);
}

function absoluteSecUrl(href: string) {
  if (href.startsWith("http://") || href.startsWith("https://")) return href;
  if (href.startsWith("/")) return `https://www.sec.gov${href}`;
  return `https://www.sec.gov/${href}`;
}

function parseAtomEntries(atomXml: string) {
  const entries = atomXml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const out: Array<{ href: string; title?: string }> = [];
  for (const e of entries) {
    const href =
      e.match(/<link[^>]+href="([^"]+)"[^>]*rel="alternate"[^>]*\/>/i)?.[1] ??
      e.match(/<link[^>]+rel="alternate"[^>]+href="([^"]+)"[^>]*\/>/i)?.[1] ??
      e.match(/<link[^>]+href="([^"]+)"[^>]*\/>/i)?.[1] ??
      null;
    if (!href) continue;
    const titleRaw = e.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const title = titleRaw ? titleRaw.replace(/\s+/g, " ").trim() : null;
    out.push(title ? { href: absoluteSecUrl(href), title } : { href: absoluteSecUrl(href) });
  }
  return out;
}

function indexJsonFromArchivesIndexUrl(u: string) {
  // https://www.sec.gov/Archives/edgar/data/<cik>/<accNoDash>/<acc>-index.htm
  // -> https://www.sec.gov/Archives/edgar/data/<cik>/<accNoDash>/index.json
  const m = String(u ?? "").match(
    /^(?:https?:\/\/www\.sec\.gov)?\/Archives\/edgar\/data\/(\d+)\/(\d{10}\d{2}\d{6})\/\d{10}-\d{2}-\d{6}-index\.html?$/i,
  );
  if (!m) return null;
  const cik = m[1]!;
  const accNoDash = m[2]!;
  return `https://www.sec.gov/Archives/edgar/data/${cik}/${accNoDash}/index.json`;
}

/**
 * Enqueue Form 4 filings from SEC "current filings" Atom feed.
 * This is much less bursty than crawling index.json at scale.
 *
 * Feed example:
 * https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&owner=only&count=100&output=atom&start=0
 */
export async function enqueueCurrentForm4Feed(opts: { pages: number; pageSize?: number }): Promise<EnqueueCurrentFeedResult> {
  const pageSize = Number.isFinite(opts.pageSize) ? Math.max(20, Math.min(100, opts.pageSize!)) : 100;
  const pages = Math.max(1, Math.min(20, opts.pages));

  const seen = new Set<string>();
  let found = 0;
  let enqueued = 0;
  let skipped_existing = 0;
  const queue_ids: string[] = [];

  // Page-by-page: one SEC timeout must not wipe the whole live Form 4 cycle.
  for (let p = 0; p < pages; p++) {
    const start = p * pageSize;
    const url = `https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=4&owner=only&count=${pageSize}&output=atom&start=${start}`;
    let atom: string;
    try {
      atom = await secFetchText(url);
    } catch (e) {
      console.warn(`[sec] form4_feed_page_failed start=${start}`, e instanceof Error ? e.message : e);
      continue;
    }
    const entries = parseAtomEntries(atom);
    const urls: string[] = [];
    for (const it of entries) {
      found += 1;
      const filingUrl = indexJsonFromArchivesIndexUrl(it.href) ?? it.href;
      if (seen.has(filingUrl)) continue;
      seen.add(filingUrl);
      urls.push(filingUrl);
    }
    if (!urls.length) continue;
    const batch = await enqueueQueueUrlsBatch({
      urls,
      sourceType: "sec_form4",
      priority: 10,
    });
    enqueued += batch.enqueued;
    skipped_existing += batch.skipped_existing;
    queue_ids.push(...batch.queue_ids);
  }

  return { pages, found, enqueued, skipped_existing, queue_ids };
}

/**
 * Enqueue filings from SEC "current filings" Atom feed for a given form type.
 * Example types: "8-K", "10-Q", "10-K", "4"
 */
export async function enqueueCurrentFilingFeed(opts: {
  formType: string;
  pages: number;
  pageSize?: number;
  sourceType: string;
  priority?: number;
}): Promise<EnqueueCurrentFeedResult> {
  const pageSize = Number.isFinite(opts.pageSize) ? Math.max(20, Math.min(100, opts.pageSize!)) : 100;
  const pages = Math.max(1, Math.min(20, opts.pages));
  const formType = String(opts.formType ?? "").trim();
  const sourceType = String(opts.sourceType ?? "").trim() || "sec_filing";
  const priority = Number.isFinite(opts.priority) ? Math.max(0, Math.min(100, Number(opts.priority))) : 5;

  if (!formType) throw new Error("form_type_required");

  const seen = new Set<string>();
  const urls: string[] = [];
  let found = 0;

  for (let p = 0; p < pages; p++) {
    const start = p * pageSize;
    const url = `https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=${encodeURIComponent(
      formType,
    )}&count=${pageSize}&output=atom&start=${start}`;
    let atom: string;
    try {
      atom = await secFetchText(url);
    } catch (e) {
      console.warn(
        `[sec] filing_feed_page_failed form=${formType} start=${start}`,
        e instanceof Error ? e.message : e,
      );
      continue;
    }
    const entries = parseAtomEntries(atom);
    for (const it of entries) {
      found += 1;
      const filingUrl = indexJsonFromArchivesIndexUrl(it.href) ?? it.href;
      if (seen.has(filingUrl)) continue;
      seen.add(filingUrl);
      urls.push(filingUrl);
    }
  }

  if (!urls.length) {
    return { pages, found, enqueued: 0, skipped_existing: 0, queue_ids: [] };
  }

  const { queue_ids, enqueued, skipped_existing } = await enqueueQueueUrlsBatch({
    urls,
    sourceType,
    priority,
  });

  return { pages, found, enqueued, skipped_existing, queue_ids };
}

/** Batch enqueue with exact-URL existence checks + ON CONFLICT (pooler-safe). */
async function enqueueQueueUrlsBatch(opts: {
  urls: string[];
  sourceType: string;
  priority: number;
}): Promise<{ queue_ids: string[]; enqueued: number; skipped_existing: number }> {
  const queue_ids: string[] = [];
  let enqueued = 0;
  let skipped_existing = 0;
  if (!opts.urls.length) return { queue_ids, enqueued, skipped_existing };

  const chunkSize = Math.max(50, Math.min(500, Number(process.env.BACKFILL_ENQUEUE_CHUNK ?? 200) || 200));
  for (let i = 0; i < opts.urls.length; i += chunkSize) {
    const chunk = opts.urls.slice(i, i + chunkSize);
    const existingRows = await db.query<{ url: string }>(
      `SELECT url FROM document_queue WHERE source_type = $2 AND url = ANY($1::text[])`,
      [chunk, opts.sourceType],
    );
    const existing = new Set(existingRows.map((r) => r.url));
    const missing = chunk.filter((u) => !existing.has(u));
    if (missing.length) {
      const filed = await db.query<{ url: string }>(`SELECT url FROM filings WHERE url = ANY($1::text[])`, [missing]);
      for (const r of filed) existing.add(r.url);
    }

    const toInsert = chunk.filter((u) => !existing.has(u));
    skipped_existing += chunk.length - toInsert.length;
    if (!toInsert.length) continue;

    const inserted = await db.query<{ id: string }>(
      `
      INSERT INTO document_queue (url, source_type, status, priority, attempts, next_attempt_at)
      SELECT u, $2, 'ready_to_parse', $3, 0, now()
      FROM unnest($1::text[]) AS u
      ON CONFLICT (url, source_type) DO NOTHING
      RETURNING id
      `,
      [toInsert, opts.sourceType, opts.priority],
    );
    for (const r of inserted) queue_ids.push(r.id);
    enqueued += inserted.length;
    skipped_existing += Math.max(0, toInsert.length - inserted.length);
  }

  return { queue_ids, enqueued, skipped_existing };
}

let secTickerTitleMapCache: { at: number; map: Map<string, string> } | null = null;
const SEC_TICKER_TITLE_MAP_TTL_MS = 24 * 60 * 60 * 1000;

type CompanyTickerRow = { cik_str?: number; ticker?: string; title?: string };

type CompanyTickersBundle = {
  at: number;
  titleMap: Map<string, string>;
  byTicker: Map<string, { cik: string; title?: string }>;
};

let companyTickersBundle: CompanyTickersBundle | null = null;
let companyTickersInflight: Promise<CompanyTickersBundle> | null = null;

function buildCompanyTickersBundle(data: Record<string, CompanyTickerRow>): CompanyTickersBundle {
  const titleMap = new Map<string, string>();
  const byTicker = new Map<string, { cik: string; title?: string }>();
  for (const k of Object.keys(data)) {
    const row = data[k];
    const t = String(row?.ticker ?? "").trim().toUpperCase();
    const title = String(row?.title ?? "").trim();
    const cikNum = Number(row?.cik_str);
    if (!t || !Number.isFinite(cikNum)) continue;
    const cik = String(cikNum).padStart(10, "0");
    if (title) titleMap.set(t, title);
    byTicker.set(t, title ? { cik, title } : { cik });
  }
  return { at: Date.now(), titleMap, byTicker };
}

/** One fetch per TTL / single-flight — shared by title map + CIK resolve. */
async function loadCompanyTickersBundle(): Promise<CompanyTickersBundle> {
  const now = Date.now();
  if (companyTickersBundle && now - companyTickersBundle.at < SEC_TICKER_TITLE_MAP_TTL_MS) {
    return companyTickersBundle;
  }
  if (!companyTickersInflight) {
    companyTickersInflight = (async () => {
      try {
        const data = (await secFetchJson("https://www.sec.gov/files/company_tickers.json")) as Record<
          string,
          CompanyTickerRow
        >;
        companyTickersBundle = buildCompanyTickersBundle(data);
        secTickerTitleMapCache = { at: companyTickersBundle.at, map: companyTickersBundle.titleMap };
        return companyTickersBundle;
      } catch (err) {
        if (companyTickersBundle) return companyTickersBundle;
        throw err;
      } finally {
        companyTickersInflight = null;
      }
    })();
  }
  return companyTickersInflight;
}

/** Cached ticker → SEC company title (company_tickers.json). */
export async function getSecTickerTitleMap(): Promise<Map<string, string>> {
  try {
    const bundle = await loadCompanyTickersBundle();
    return bundle.titleMap;
  } catch {
    if (secTickerTitleMapCache) return secTickerTitleMapCache.map;
    return new Map();
  }
}

/**
 * Resolve a ticker → CIK using SEC's published mapping (cached — never hammers company_tickers.json).
 */
export async function resolveCikForTicker(tickerInput: string): Promise<{ cik: string; title?: string }> {
  const ticker = normalizeTicker(tickerInput);
  const bundle = await loadCompanyTickersBundle();
  const hit = bundle.byTicker.get(ticker);
  if (hit) return hit;
  throw new Error(`ticker_not_found ${ticker}`);
}

const cikInstitutionNameCache = new Map<string, string>();

/** True when a filer label is our CIK fallback (e.g. "CIK 2149024") rather than a real name. */
export function isCikPlaceholderDisplayName(name: string | null | undefined): boolean {
  return /^CIK\s+\d{1,10}$/i.test(String(name ?? "").trim());
}

/** SEC submissions name for a 13F filer CIK — cached in-process. */
export async function resolveInstitutionNameFromCik(cikInput: string): Promise<string | null> {
  const digits = String(cikInput ?? "").replace(/\D/g, "");
  if (!digits) return null;
  const cik10 = digits.padStart(10, "0");
  const cached = cikInstitutionNameCache.get(cik10);
  if (cached) return cached;

  try {
    const subs = (await secFetchJson(`https://data.sec.gov/submissions/CIK${cik10}.json`)) as { name?: string };
    const name = subs?.name ? String(subs.name).trim() : null;
    if (name) cikInstitutionNameCache.set(cik10, name);
    return name;
  } catch {
    return null;
  }
}

type SubmissionsFilingArrays = {
  accessionNumber?: string[];
  filingDate?: string[];
  reportDate?: string[];
  acceptanceDateTime?: string[];
  form?: string[];
  primaryDocument?: string[];
};

type Submissions = {
  cik: string;
  name?: string;
  filings?: {
    recent?: SubmissionsFilingArrays;
    files?: Array<{ name?: string; filingCount?: number; filingTo?: string }>;
  };
};

function accessionToArchivePath(cik10: string, accession: string) {
  const nodash = accession.replace(/-/g, "");
  return `https://www.sec.gov/Archives/edgar/data/${String(Number(cik10))}/${nodash}`;
}

function accessionToIndexJsonUrl(cik10: string, accession: string) {
  const base = accessionToArchivePath(cik10, accession);
  return `${base}/index.json`;
}

function quarterForMonth(m0: number) {
  // m0 is 0-based month.
  if (m0 <= 2) return 1;
  if (m0 <= 5) return 2;
  if (m0 <= 8) return 3;
  return 4;
}

function yyyymmdd(d: Date) {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${y}${m}${dd}`;
}

async function fetchMasterIdxForDate(dayUtc: Date): Promise<string> {
  const year = dayUtc.getUTCFullYear();
  const q = quarterForMonth(dayUtc.getUTCMonth());
  const stamp = yyyymmdd(dayUtc);
  const url = `https://www.sec.gov/Archives/edgar/daily-index/${year}/QTR${q}/master.${stamp}.idx`;
  return await secFetchText(url);
}

function parseMasterIdxForForms(masterIdx: string, formsWanted: Set<string>) {
  const lines = masterIdx.split(/\r?\n/);
  const out: Array<{ cik: string; company: string; form: string; accession: string; filed_date: string; filename: string }> = [];
  for (const line of lines) {
    if (!line.includes("|")) continue;
    const parts = line.split("|");
    if (parts.length < 5) continue;
    const cik = parts[0]?.trim() ?? "";
    const company = parts[1]?.trim() ?? "";
    const form = parts[2]?.trim() ?? "";
    const filed_date = parts[3]?.trim() ?? "";
    const filename = parts[4]?.trim() ?? "";
    if (!formsWanted.has(form)) continue;
    const m = filename.match(/\/(\d{10}-\d{2}-\d{6})\.txt$/);
    const accession = m?.[1] ?? null;
    if (!accession) continue;
    out.push({ cik, company, form, accession, filed_date, filename });
  }
  return out;
}

function parseMasterIdxForForm4(masterIdx: string) {
  return parseMasterIdxForForms(masterIdx, new Set(["4"])).map(({ cik, company, accession, filed_date, filename }) => ({
    cik,
    company,
    accession,
    filed_date,
    filename,
  }));
}

export type EnqueueDailyIndexDayResult = {
  day: string;
  form: string;
  sourceType: string;
  found: number;
  enqueued: number;
  skipped_existing: number;
  index_missing: boolean;
  /** True when a hard limit stopped early — caller must NOT advance the day cursor. */
  truncated: boolean;
  /** Chunk to resume on when truncated; 0 when this form/day pass finished. */
  nextChunkIndex: number;
};

/** Enqueue one form type from a single SEC daily master.idx (historical backfill). */
export async function enqueueFilingsFromDailyIndexDay(opts: {
  dayUtc: Date;
  form: string;
  sourceType: string;
  priority?: number;
  /** Max *new* enqueues for this form/day. 0 / omitted = no cap (full day, no holes). */
  limit?: number;
  /** Count skips only — do not insert; truncate when any new URL would be enqueued. */
  scanOnly?: boolean;
  /** Resume mid-day scan — chunk index (BACKFILL_ENQUEUE_CHUNK sized steps through master.idx). */
  startChunkIndex?: number;
  /** Max inserts per tick when scanOnly fills queue gaps (trickle=0 walk). */
  gapFillLimit?: number;
}): Promise<EnqueueDailyIndexDayResult> {
  const form = String(opts.form ?? "").trim();
  const sourceType = String(opts.sourceType ?? "").trim() || "sec_filing";
  const scanOnly = opts.scanOnly === true;
  const priority = Number.isFinite(opts.priority) ? Math.max(0, Math.min(100, Number(opts.priority))) : 1;
  const rawLimit = Number(opts.limit);
  // 0 = unlimited. Positive caps new inserts only — we still scan the full master.idx so skips don't create holes.
  const limit =
    scanOnly || !(Number.isFinite(rawLimit) && rawLimit > 0)
      ? 0
      : Math.max(1, Math.min(50_000, Math.floor(rawLimit)));
  const day = yyyymmdd(opts.dayUtc);

  let master: string;
  try {
    master = await fetchMasterIdxForDate(opts.dayUtc);
  } catch {
    return {
      day,
      form,
      sourceType,
      found: 0,
      enqueued: 0,
      skipped_existing: 0,
      index_missing: true,
      truncated: false,
      nextChunkIndex: 0,
    };
  }

  const filings = parseMasterIdxForForms(master, new Set([form]));
  const found = filings.length;
  let enqueued = 0;
  let skipped_existing = 0;
  let truncated = false;

  // Batch existence checks + inserts. Per-row round-trips through the transaction
  // pooler melted Supabase (ECHECKOUTTIMEOUT) and capped historical drain.
  const chunkSize = Math.max(50, Math.min(500, Number(process.env.BACKFILL_ENQUEUE_CHUNK ?? 200) || 200));
  const totalChunks = filings.length > 0 ? Math.ceil(filings.length / chunkSize) : 0;
  let startChunk = Math.max(0, Math.floor(Number(opts.startChunkIndex ?? 0) || 0));
  if (startChunk >= totalChunks) startChunk = 0;

  let stopChunk = startChunk;

  for (let ci = startChunk; ci < totalChunks; ci++) {
    stopChunk = ci;
    const i = ci * chunkSize;
    if (limit > 0 && enqueued >= limit) {
      truncated = true;
      break;
    }

    const chunk = filings.slice(i, i + chunkSize);
    // master.idx can list the same accession more than once — dedupe before insert
    // or a single multi-row INSERT hits document_queue_url_source_unique.
    const urls: string[] = [];
    const seenUrl = new Set<string>();
    for (const f of chunk) {
      const cik10 = String(Number(f.cik)).padStart(10, "0");
      const url = accessionToIndexJsonUrl(cik10, f.accession);
      if (seenUrl.has(url)) {
        skipped_existing += 1;
        continue;
      }
      seenUrl.add(url);
      urls.push(url);
    }

    const existingRows = await db.query<{ url: string }>(
      `
      SELECT url FROM document_queue WHERE source_type = $2 AND url = ANY($1::text[])
      `,
      [urls, sourceType],
    );
    const existing = new Set(existingRows.map((r) => r.url));
    // Walk-only: queue check is enough — skip filings probe to lighten pool load.
    if (!scanOnly && urls.some((u) => !existing.has(u))) {
      const missing = urls.filter((u) => !existing.has(u));
      const filed = await db.query<{ url: string }>(
        `SELECT url FROM filings WHERE url = ANY($1::text[])`,
        [missing],
      );
      for (const r of filed) existing.add(r.url);
    }

    const toInsert: string[] = [];
    for (const url of urls) {
      if (existing.has(url)) {
        skipped_existing += 1;
        continue;
      }
      if (limit > 0 && enqueued + toInsert.length >= limit) {
        truncated = true;
        break;
      }
      toInsert.push(url);
    }

    if (toInsert.length) {
      if (scanOnly) {
        const gapN = Math.max(
          1,
          Math.min(toInsert.length, Math.floor(Number(opts.gapFillLimit ?? 1) || 1)),
        );
        const micro = toInsert.slice(0, gapN);
        const inserted = await db.query<{ id: string }>(
          `
          INSERT INTO document_queue (url, source_type, status, priority, attempts, next_attempt_at)
          SELECT u, $2, 'ready_to_parse', $3, 0, now()
          FROM unnest($1::text[]) AS u
          ON CONFLICT (url, source_type) DO NOTHING
          RETURNING id
          `,
          [micro, sourceType, priority],
        );
        enqueued += inserted.length;
        skipped_existing += Math.max(0, micro.length - inserted.length);
        truncated = true;
        break;
      }
      // ON CONFLICT: live enqueue can race this backfill path under max concurrency.
      const inserted = await db.query<{ id: string }>(
        `
        INSERT INTO document_queue (url, source_type, status, priority, attempts, next_attempt_at)
        SELECT u, $2, 'ready_to_parse', $3, 0, now()
        FROM unnest($1::text[]) AS u
        ON CONFLICT (url, source_type) DO NOTHING
        RETURNING id
        `,
        [toInsert, sourceType, priority],
      );
      enqueued += inserted.length;
      skipped_existing += Math.max(0, toInsert.length - inserted.length);
    }

    if (truncated) break;
  }

  return {
    day,
    form,
    sourceType,
    found,
    enqueued,
    skipped_existing,
    index_missing: false,
    truncated,
    nextChunkIndex: truncated ? stopChunk : 0,
  };
}

/**
 * Enqueue recent Form 4 filings for all issuers using SEC daily index (master.idx).
 * Each queue item is the filing directory `index.json` URL (so we can resolve form4.xml reliably).
 */
export async function enqueueRecentForm4Global(opts?: { daysBack?: number; limit?: number }): Promise<EnqueueGlobalResult> {
  const days_back = Number.isFinite(opts?.daysBack) ? Math.max(1, Math.min(14, opts!.daysBack!)) : 1;
  const limit = Number.isFinite(opts?.limit) ? Math.max(1, Math.min(2000, opts!.limit!)) : 500;

  const queue_ids: string[] = [];
  let found = 0;
  let enqueued = 0;
  let skipped_existing = 0;

  for (let i = 0; i < days_back; i++) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    let master: string;
    try {
      master = await fetchMasterIdxForDate(d);
    } catch (e) {
      // Missing index for weekends/holidays is expected.
      continue;
    }
    const filings = parseMasterIdxForForm4(master);
    for (const f of filings) {
      found += 1;
      if (found > limit) break;

      const cik10 = String(Number(f.cik)).padStart(10, "0");
      const indexUrl = accessionToIndexJsonUrl(cik10, f.accession);

      const existing = await db.one<{ id: string }>(
        `
        SELECT id FROM document_queue WHERE url = $1 AND source_type = 'sec_form4'
        UNION ALL
        SELECT id FROM filings WHERE url = $1
        LIMIT 1
        `,
        [indexUrl],
      );

      if (existing) {
        skipped_existing += 1;
        continue;
      }

      const r = await db.one<{ id: string }>(
        `
        INSERT INTO document_queue (url, source_type, status, priority, attempts, next_attempt_at)
        VALUES ($1, $2, 'ready_to_parse', 10, 0, now())
        RETURNING id
        `,
        [indexUrl, "sec_form4"],
      );
      if (r?.id) {
        queue_ids.push(r.id);
        enqueued += 1;
      }

      // Lightweight company upsert (by name); ticker often unavailable from master.idx.
      if (f.company) {
        await db.query(
          `
          INSERT INTO companies (name, updated_at)
          VALUES ($1, now())
          ON CONFLICT (name) DO UPDATE SET updated_at = now()
          `,
          [f.company],
        );
      }
    }
    if (found > limit) break;
  }

  return { days_back, found, enqueued, skipped_existing, queue_ids };
}

/**
 * Enqueue latest Form 4 filings for a given ticker.
 *
 * Implementation: use `submissions/CIK##########.json` and queue each Form 4 primary document URL.
 * We keep it simple: each queued item is one filing document (usually XML).
 */
export async function enqueueLatestForm4ForTicker(opts: { ticker: string; limit?: number }): Promise<EnqueueResult> {
  const ticker = normalizeTicker(opts.ticker);
  const limit = Number.isFinite(opts.limit) ? Math.max(1, Math.min(100, opts.limit!)) : 25;

  const { cik, title } = await resolveCikForTicker(ticker);
  const subs = (await secFetchJson(`https://data.sec.gov/submissions/CIK${cik}.json`)) as Submissions;

  const recent = subs.filings?.recent;
  const forms = recent?.form ?? [];
  const accs = recent?.accessionNumber ?? [];
  const primaries = recent?.primaryDocument ?? [];
  const filingDates = recent?.filingDate ?? [];

  const queue_ids: string[] = [];
  let found = 0;
  let enqueued = 0;
  let skipped_existing = 0;

  for (let i = 0; i < forms.length; i++) {
    if (forms[i] !== "4") continue;
    const accession = accs[i];
    const primary = primaries[i];
    if (!accession || !primary) continue;
    found += 1;
    if (found > limit) break;

    const docUrl = accessionToIndexJsonUrl(cik, accession);

    // If it already exists in queue or parsed, skip.
    const existing = await db.one<{ id: string }>(
      `
      SELECT id FROM document_queue WHERE url = $1 AND source_type = 'sec_form4'
      UNION ALL
      SELECT id FROM filings WHERE url = $1
      LIMIT 1
      `,
      [docUrl],
    );

    if (existing) {
      skipped_existing += 1;
      continue;
    }

    const r = await db.one<{ id: string }>(
      `
      INSERT INTO document_queue (url, source_type, status, priority, attempts, next_attempt_at)
      VALUES ($1, $2, 'ready_to_parse', 10, 0, now())
      RETURNING id
      `,
      [docUrl, "sec_form4"],
    );
    if (r?.id) {
      queue_ids.push(r.id);
      enqueued += 1;
    }
  }

  // Optional: upsert a company row for convenience (name, ticker).
  if (title) {
    await db.query(
      `
      INSERT INTO companies (name, ticker, updated_at)
      VALUES ($1, $2, now())
      ON CONFLICT (name) DO UPDATE SET ticker = EXCLUDED.ticker, updated_at = now()
      `,
      [title, ticker],
    );
  }

  return { ticker, cik, found, enqueued, skipped_existing, queue_ids };
}

/**
 * Enqueue latest filings for a ticker (by form types) using submissions.
 * Queue items are filing directory `index.json` URLs (stable + lets us resolve the primary doc).
 */
export async function enqueueLatestFilingsForTicker(opts: {
  ticker: string;
  forms: string[];
  limit?: number;
  sourceType?: string;
}): Promise<EnqueueLatestFilingsResult> {
  const ticker = normalizeTicker(opts.ticker);
  const formsWanted = (opts.forms ?? []).map((s) => String(s).trim()).filter(Boolean);
  const limit = Number.isFinite(opts.limit) ? Math.max(1, Math.min(100, opts.limit!)) : 25;
  const sourceType = String(opts.sourceType ?? "sec_filing").trim() || "sec_filing";

  const { cik, title } = await resolveCikForTicker(ticker);
  let issuerId: string | null = null;
  if (title) {
    const { ensureIssuer } = await import("../v2/canonical.js");
    const issuer = await ensureIssuer({ ticker, name: title, cik });
    issuerId = issuer.id;
  }
  const subs = (await secFetchJson(`https://data.sec.gov/submissions/CIK${cik}.json`)) as Submissions;
  const recent = subs.filings?.recent;
  const forms = recent?.form ?? [];
  const accs = recent?.accessionNumber ?? [];

  const queue_ids: string[] = [];
  let found = 0;
  let enqueued = 0;
  let skipped_existing = 0;

  for (let i = 0; i < forms.length; i++) {
    const f = String(forms[i] ?? "");
    if (!formsWanted.includes(f)) continue;
    const accession = accs[i];
    if (!accession) continue;
    found += 1;
    if (found > limit) break;

    const indexUrl = accessionToIndexJsonUrl(cik, accession);
    const existing = await db.one<{ id: string }>(
      `
      SELECT id FROM document_queue WHERE url = $1 AND source_type = $2
      UNION ALL
      SELECT id FROM filings WHERE url = $1
      LIMIT 1
      `,
      [indexUrl, sourceType],
    );
    if (existing) {
      skipped_existing += 1;
      continue;
    }

    const r = await db.one<{ id: string }>(
      `
      INSERT INTO document_queue (url, source_type, issuer_id, status, priority, attempts, next_attempt_at)
      VALUES ($1, $2, $3, 'ready_to_parse', 5, 0, now())
      RETURNING id
      `,
      [indexUrl, sourceType, issuerId],
    );
    if (r?.id) {
      queue_ids.push(r.id);
      enqueued += 1;
    }
  }

  return { ticker, cik, forms: formsWanted, found, enqueued, skipped_existing, queue_ids };
}

function padCik10(cik: string): string {
  const digits = String(cik ?? "").replace(/\D/g, "");
  return digits.padStart(10, "0").slice(-10);
}

/** Turned away before we tracked them, or the SEC did not answer at the time. Neither says anything about the filing itself. */
const WORTH_ANOTHER_TRY = "^(skipped_outside_tracked_universe$|sec_fetch_failed|form4_missing_filing_date)";

/**
 * Queue every filing of one filer since a day, unless we have it. The same filing has a different address under each of
 * its parties, so it is recognised by its accession number. One that was turned away before its filer was tracked comes back.
 */
export async function enqueueFilerHistory(opts: {
  cik: string;
  groups: readonly { forms: readonly string[]; sourceType: string }[];
  since: string;
  priority: number;
}): Promise<{ name: string | null; found: number; enqueued: number }> {
  const cik10 = padCik10(opts.cik);
  const root = (await secFetchJson(`https://data.sec.gov/submissions/CIK${cik10}.json`)) as Submissions;
  const pages: SubmissionsFilingArrays[] = root.filings?.recent ? [root.filings.recent] : [];
  for (const file of root.filings?.files ?? []) {
    if (!file.name || (file.filingTo && file.filingTo < opts.since)) continue;
    pages.push((await secFetchJson(`https://data.sec.gov/submissions/${file.name}`)) as SubmissionsFilingArrays);
  }

  let found = 0;
  let enqueued = 0;
  for (const group of opts.groups) {
    const wanted = new Map<string, string>();
    for (const page of pages) {
      page.form?.forEach((form, i) => {
        const accession = page.accessionNumber?.[i];
        if (!accession || !group.forms.includes(form) || String(page.filingDate?.[i] ?? "") < opts.since) return;
        wanted.set(accession.replace(/-/g, ""), accessionToIndexJsonUrl(cik10, accession));
      });
    }
    found += wanted.size;
    if (!wanted.size) continue;
    const rows = await db.query<{ id: string }>(
      `WITH wanted AS (SELECT * FROM unnest($1::text[], $2::text[]) AS w(accession, url)),
       queued AS (
         SELECT q.id, q.status::text, q.last_error, substring(q.url from '/(\\d{18})/') AS accession FROM document_queue q
         WHERE q.source_type = $3 AND substring(q.url from '/(\\d{18})/') = ANY($1::text[])
       ),
       stored AS (SELECT DISTINCT substring(f.url from '/(\\d{18})/') AS accession FROM filings f WHERE f.source_type = $3 AND f.url IS NOT NULL),
       back AS (
         UPDATE document_queue d SET status = 'ready_to_parse', attempts = 0, last_error = NULL, next_attempt_at = NULL, priority = $4, updated_at = now()
         WHERE d.id IN (
           SELECT DISTINCT ON (q.accession) q.id FROM queued q
           WHERE q.status = 'dead' AND q.last_error ~ $5
             AND NOT EXISTS (SELECT 1 FROM stored s WHERE s.accession = q.accession)
             AND NOT EXISTS (SELECT 1 FROM queued o WHERE o.accession = q.accession AND NOT (o.status = 'dead' AND coalesce(o.last_error, '') ~ $5))
         ) RETURNING d.id
       ),
       added AS (
         INSERT INTO document_queue (url, source_type, status, priority, attempts, next_attempt_at)
         SELECT w.url, $3, 'ready_to_parse', $4, 0, now() FROM wanted w
         WHERE NOT EXISTS (SELECT 1 FROM queued q WHERE q.accession = w.accession) AND NOT EXISTS (SELECT 1 FROM stored s WHERE s.accession = w.accession)
         ON CONFLICT (url, source_type) DO NOTHING RETURNING id
       )
       SELECT id FROM back UNION ALL SELECT id FROM added`,
      [[...wanted.keys()], [...wanted.values()], group.sourceType, opts.priority, WORTH_ANOTHER_TRY],
    );
    enqueued += rows.length;
  }
  return { name: root.name ?? null, found, enqueued };
}

type FilingIndexJson = { directory?: { item?: Array<{ name?: string; size?: number }> } };

async function fetchFilingPrimaryFromIndex(
  indexJsonUrl: string,
  idx: FilingIndexJson,
): Promise<{ url: string; text: string }> {
  const items: Array<{ name?: string; size?: number }> = idx?.directory?.item ?? [];
  const rows = items
    .map((it) => ({ name: String(it?.name ?? ""), size: Number(it?.size ?? 0) }))
    .filter((it) => it.name);

  const candidates = rows
    .filter((it) => !/-index\.html?$/i.test(it.name))
    .filter((it) => /\.(html?|txt)$/i.test(it.name))
    .sort((a, b) => (b.size || 0) - (a.size || 0));

  const pick = candidates[0]?.name ?? rows.find((it) => /\.txt$/i.test(it.name))?.name ?? null;
  if (!pick) throw new Error("filing_primary_doc_not_found_in_index");
  const base = indexJsonUrl.replace(/\/index\.json$/, "");
  const url = `${base}/${pick}`;
  const text = await secFetchText(url);
  return { url, text };
}

/** Primary cover doc plus information-table XML for 13F parsing (no LLM). */
export async function fetch13fFilingBundle(indexJsonUrl: string): Promise<{ url: string; text: string; bundle: string }> {
  if (!indexJsonUrl.endsWith("/index.json")) {
    const primary = await fetchFilingPrimaryText(indexJsonUrl);
    return { url: primary.url, text: primary.text, bundle: primary.text };
  }

  const idx = (await secFetchJson(indexJsonUrl)) as FilingIndexJson;
  // The complete submission preserves verified SEC header dates and every XML table.
  const submission = idx.directory?.item?.find(it => /^\d{10}-\d{2}-\d{6}\.txt$/.test(String(it.name ?? '')));
  if (submission?.name) {
    const url = indexJsonUrl.replace(/index\.json$/, submission.name);
    const text = await secFetchText(url);
    return { url, text, bundle: text };
  }
  const primary = await fetchFilingPrimaryFromIndex(indexJsonUrl, idx);
  const items = (idx?.directory?.item ?? [])
    .map((it) => ({ name: String(it?.name ?? ""), size: Number(it?.size ?? 0) }))
    .filter((it) => it.name);
  const base = indexJsonUrl.replace(/\/index\.json$/, "");

  const infoNames = items
    .filter(
      (it) =>
        /infotable/i.test(it.name) ||
        /informationtable/i.test(it.name) ||
        (/\.xml$/i.test(it.name) && /table|holdings|13f/i.test(it.name)),
    )
    .sort((a, b) => (b.size || 0) - (a.size || 0))
    .map((it) => it.name);

  const parts = [primary.text];
  for (const name of infoNames.slice(0, 4)) {
    try {
      const chunk = await secFetchText(`${base}/${name}`);
      if (chunk.includes("infoTable") || chunk.includes("nameOfIssuer")) parts.push(chunk);
    } catch {
      // optional supplemental table file
    }
  }

  return { url: primary.url, text: primary.text, bundle: parts.join("\n\n") };
}

export async function fetchFilingPrimaryText(indexJsonUrl: string): Promise<{ url: string; text: string }> {
  if (!indexJsonUrl.endsWith("/index.json")) {
    const txt = await secFetchText(indexJsonUrl);
    return { url: indexJsonUrl, text: txt };
  }

  const idx = (await secFetchJson(indexJsonUrl)) as FilingIndexJson;
  return fetchFilingPrimaryFromIndex(indexJsonUrl, idx);
}

export async function fetchForm4Text(url: string): Promise<string> {
  // We queue `index.json` URLs so we can reliably find form4.xml in the filing folder.
  if (url.endsWith("/index.json")) {
    const idx = (await secFetchJson(url)) as any;
    const items: Array<{ name?: string }> = idx?.directory?.item ?? [];
    const names = items.map((it) => String(it?.name ?? "")).filter(Boolean);
    const pick =
      names.find((n) => /form4\.xml$/i.test(n)) ??
      names.find((n) => /form4.*\.xml$/i.test(n)) ??
      names.find((n) => /\.xml$/i.test(n)) ??
      null;
    if (!pick) throw new Error("form4_xml_not_found_in_index");
    const base = url.replace(/\/index\.json$/, "");
    return await secFetchText(`${base}/${pick}`);
  }

  // If we queued an Archives "filing documents" page, parse it and grab the XML.
  // Example:
  // https://www.sec.gov/Archives/edgar/data/<cik>/<accessionNoDash>/<accession>-index.htm
  if (/-index\.html?$/i.test(url) && url.includes("/Archives/edgar/data/")) {
    const html = await secFetchText(url);
    const hrefs = Array.from(html.matchAll(/href="([^"]+)"/gi))
      .map((m) => m?.[1])
      .filter((h): h is string => Boolean(h));

    const xmlLinks = hrefs
      .filter((h) => /\.xml(\?|$)/i.test(h))
      .map((h) => absoluteSecUrl(h));

    // Prefer the actual filing XML (not the XSL-rendered variant).
    // Many index pages include both:
    //   .../xslF345X06/primary_doc.xml  (rendering helper)
    //   .../primary_doc.xml            (raw filing)
    const nonXsl = xmlLinks.filter((h) => !/\/xsl/i.test(h));
    const pool = nonXsl.length ? nonXsl : xmlLinks;

    const ordered = [
      ...pool.filter((h) => /form4\.xml(\?|$)/i.test(h)),
      ...pool.filter((h) => /primary_doc\.xml(\?|$)/i.test(h)),
      ...pool.filter((h) => /ownership\.xml(\?|$)/i.test(h)),
      ...pool.filter((h) => /form4/i.test(h) && /\.xml(\?|$)/i.test(h)),
      ...pool.filter((h) => /f345/i.test(h) && /\.xml(\?|$)/i.test(h)),
      ...pool,
    ].filter((h, i, a) => a.indexOf(h) === i);

    if (!ordered.length) throw new Error("form4_xml_not_found_in_archives_index");

    // Fallback strategy: some filings include "rendering helper" XMLs that may be missing
    // transaction blocks. Try a few candidates and pick the first that looks like a real
    // ownership document with transaction tags.
    const looksLikeOwnershipDoc = (xml: string) =>
      /<\s*ownershipDocument\b/i.test(xml) &&
      (/<(?:[A-Za-z_][\w.-]*:)?transactionCode\b/i.test(xml) ||
        /<(?:[A-Za-z_][\w.-]*:)?nonDerivativeTransaction\b/i.test(xml) ||
        /<(?:[A-Za-z_][\w.-]*:)?derivativeTransaction\b/i.test(xml));

    const maxTries = Math.min(6, ordered.length);
    let firstXml: string | null = null;
    for (let i = 0; i < maxTries; i++) {
      const candidate = ordered[i]!;
      const xml = await secFetchText(candidate);
      if (!firstXml) firstXml = xml;
      if (looksLikeOwnershipDoc(xml)) return xml;
    }

    // If none "look right", return the first successfully fetched XML.
    // (Some filings legitimately omit transaction blocks.)
    return firstXml ?? (await secFetchText(ordered[0]!));
  }

  // If we queued a filing detail page (browse-edgar HTML), resolve form4.xml from it.
  if (url.includes("/cgi-bin/browse-edgar")) {
    const html = await secFetchText(url);
    const m =
      html.match(/href="(\/Archives\/edgar\/data\/[^"]+form4\.xml)"/i) ??
      html.match(/href="(\/Archives\/edgar\/data\/[^"]+\.xml)"/i);
    const href = m?.[1] ?? null;
    if (!href) throw new Error("form4_xml_not_found_in_filing_page");
    return await secFetchText(absoluteSecUrl(href));
  }

  return await secFetchText(url);
}

