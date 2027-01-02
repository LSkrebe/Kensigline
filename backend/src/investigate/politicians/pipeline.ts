import { companyInAsset, currentTicker, resolveStockNames } from './resolve-stock.js';
import { db } from "../../core/db.js";
import { loadSenateReports } from "../../core/senate.js";
import { buildParseMeta, logParseOutcome } from "../../shared/parse-meta.js";
import { failQueueWithBackoff, markQueueDead, markQueueParsed } from "../../shared/queue.js";
import { createHash } from "node:crypto";
import { extractOgePdfText, extractPdfTextWithFallback } from "../../core/pdf.js";
import {
  MIN_HOUSE_PTR_CONFIDENT_ROWS,
  parseHousePtrPdfText,
} from "./house-ptr-parse.js";
import {
  MIN_OGE_278T_CONFIDENT_ROWS,
  parseOge278tPdfText,
} from "./oge-278t-parse.js";
import { getSecTickerTitleMap } from "../../core/sec.js";
import { isOlderThanRetentionWindow } from "../../shared/ingest-policy.js";
import { trackedPolitician, type ExploreWatchlistCatalogEntry } from "../../explore/watchlist-catalog.js";
import { parseUsdAmountRange } from "../../shared/amount-range.js";
import { lookupPoliticianCommittee } from "../../politicians/committees.js";
import {
  ensureTrackedFiler,
  ensureIssuer,
  insertFiling,
  replacePoliticianTransactions,
  upsertFeedEntry,
} from "../../v2/canonical.js";

type PoliticianPtrSource = "house_ptr" | "senate_ptr" | "oge_278t";
type Chamber = "house" | "senate" | "executive";

type ParseNextResult =
  | { processed: false; reason: "no_work" }
  | { processed: false; reason: "busy"; queue_id: string }
  | { processed: false; reason: "skipped"; queue_id: string; skip_reason: string }
  | { processed: true; queue_id: string; parsed_ids: string[]; ticker_count: number };

type PoliticianTxn = {
  owner: string | null;
  asset_name: string | null;
  ticker: string | null;
  asset_type: string | null;
  transaction_type: string | null;
  transaction_date: string | null;
  notification_date: string | null;
  amount_range: string | null;
  description: string | null;
};

type PoliticianFiling = {
  filer: { name: string | null; office: string | null; state_district: string | null };
  filing_id: string | null;
  filed_at: string | null;
  source: PoliticianPtrSource;
  is_amendment?: boolean;
  pdf_url: string | null;
  transactions: PoliticianTxn[];
  context_sentences: string[];
};

function formatIso(ts: any): string | null {
  const d = new Date(String(ts ?? ""));
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function stripNullBytes(s: string | null | undefined): string | null {
  if (s == null) return null;
  const cleaned = String(s).replace(/\u0000/g, "").trim();
  return cleaned || null;
}

export { parseUsdAmountRange } from "../../shared/amount-range.js";


async function fetchPdfBytes(url: string): Promise<Buffer> {
  const r = await fetch(url, {
    headers: { "user-agent": "kensigline/0.1 (+politicians-ptr)" },
  });
  if (!r.ok) throw new Error(`ptr_pdf_fetch_failed_${r.status}`);
  const ab = await r.arrayBuffer();
  return Buffer.from(ab);
}

const PTR_REPORTABLE_TYPES = new Set(["P", "S", "E"]);

/** Stock + option rows for P/S/E — matches Investigate PTR transaction filters in the UI. */
function filterReportableStockTransactions(txAll: PoliticianTxn[]) {
  return txAll.filter((t) => {
    const type = String(t?.transaction_type ?? "").trim().toUpperCase();
    if (!PTR_REPORTABLE_TYPES.has(type)) return false;
    const at = String(t?.asset_type ?? "").trim().toUpperCase();
    return at === "ST" || at === "OP";
  });
}

async function loadHouseFiling(url: string): Promise<{ filing: PoliticianFiling; contentSha256: string; model: string | null }> {
  // Annual financial disclosures are not PTRs — don't burn parse/OCR on them.
  if (/\/financial-pdfs\//i.test(url)) {
    throw new Error("house_not_ptr_financial_disclosure");
  }

  const pdf = await fetchPdfBytes(url);
  const contentSha256 = createHash("sha256").update(pdf).digest("hex");
  const filingId = (url.match(/\/(\d+)\.pdf$/i) ?? [])[1] ?? null;
  const { text: pdfText } = await extractPdfTextWithFallback(pdf);

  const parsed = parseHousePtrPdfText(pdfText, url);
  if (parsed.confident_rows >= MIN_HOUSE_PTR_CONFIDENT_ROWS || parsed.transactions.length) {
    return {
      contentSha256,
      model: null,
      filing: {
        filer: parsed.filer,
        filing_id: parsed.filing_id ?? filingId,
        filed_at: parsed.filed_at,
        source: "house_ptr",
        is_amendment: Boolean(parsed.is_amendment),
        pdf_url: url,
        transactions: parsed.transactions,
        context_sentences: parsed.context_sentences,
      },
    };
  }

  // Readable PTR (filer / signature / filing id) but no stock rows we can use —
  // return empty so downstream marks skipped_no_reportable, not poison low_confidence.
  const readable =
    Boolean(parsed.filer.name) ||
    Boolean(parsed.filed_at) ||
    /periodic\s*transaction|digitally\s*signed|filing\s*id\s*#?\s*\d+/i.test(pdfText);
  if (readable) {
    return {
      contentSha256,
      model: null,
      filing: {
        filer: parsed.filer,
        filing_id: parsed.filing_id ?? filingId,
        filed_at: parsed.filed_at,
        source: "house_ptr",
        is_amendment: Boolean(parsed.is_amendment),
        pdf_url: url,
        transactions: [],
        context_sentences: [],
      },
    };
  }

  // Image-only / garbage scan — permanent for our electronic pipeline.
  throw new Error("house_ptr_unreadable_scan");
}

async function loadSenateFiling(url: string): Promise<{ filing: PoliticianFiling; contentSha256: string; model: string | null }> {
  const { reports } = await loadSenateReports();
  const report = reports.find((r) => r.url === url);
  if (!report) throw new Error("senate_report_not_in_copies");
  return {
    contentSha256: createHash("sha256").update(JSON.stringify(report)).digest("hex"),
    model: null,
    filing: {
      filer: { name: report.name, office: "Senator", state_district: null },
      filing_id: report.id,
      filed_at: report.filedAt,
      source: "senate_ptr",
      pdf_url: url,
      transactions: report.transactions,
      context_sentences: [],
    },
  };
}

async function loadOge278tFiling(url: string): Promise<{ filing: PoliticianFiling; contentSha256: string; model: string | null }> {
  const pdf = await fetchPdfBytes(url);
  const contentSha256 = createHash("sha256").update(pdf).digest("hex");
  const parsed = parseOge278tPdfText(await extractOgePdfText(pdf), url);
  // A scanned name can be unreadable. The file's own name says whose report it is.
  if (!trackedPolitician(parsed.filer.name ?? "")) {
    const named = decodeURIComponent(url.split("/").at(-1) ?? "").replace(/\d.*$/, "").replace(/[^A-Za-z]+/g, " ").trim();
    parsed.filer.name = trackedPolitician(named)?.name ?? parsed.filer.name;
  }
  parsed.transactions=resolveStockNames(parsed.transactions,await getSecTickerTitleMap());
  if (parsed.confident_rows >= MIN_OGE_278T_CONFIDENT_ROWS || parsed.transactions.length) {
    return {
      contentSha256,
      model: null,
      filing: {
        filer: parsed.filer,
        filing_id: parsed.filing_id,
        filed_at: parsed.filed_at,
        source: "oge_278t",
        pdf_url: url,
        transactions: parsed.transactions,
        context_sentences: parsed.context_sentences,
      },
    };
  }

  throw new Error("oge_278t_low_confidence_parse");
}

function chamberForSource(source: PoliticianPtrSource): Chamber {
  if (source === "senate_ptr") return "senate";
  if (source === "oge_278t") return "executive";
  return "house";
}

function promptVersionForSource(source: PoliticianPtrSource): string {
  if (source === "senate_ptr") return "senate_ptr_v1";
  if (source === "oge_278t") return "oge_278t_v1";
  return "house_ptr_v1";
}

/**
 * Company names by ticker, for the tickers we trust. The SEC lists only companies that still trade and writes BRK.B as
 * BRK-B, so a ticker also counts when we already know the stock or the report itself prints it as "(WBD) [ST]".
 */
async function stockNames(lines: PoliticianTxn[], sec: Map<string, string>): Promise<Map<string, string>> {
  const tickers = [...new Set(lines.map((t) => String(t.ticker ?? "").trim().toUpperCase()).filter(Boolean))];
  const known = new Map(
    (await db.query<{ ticker: string; name: string }>(`SELECT ticker, name FROM issuers WHERE ticker = ANY($1::text[])`, [tickers])).map((r) => [r.ticker, r.name]),
  );
  const names = new Map<string, string>();
  for (const ticker of tickers) {
    const printed = lines.find((t) => t.ticker === ticker && t.asset_name?.match(/\(([A-Z.]+)\)\s*\[(?:ST|OP)\]$/)?.[1] === ticker)?.asset_name;
    const name = known.get(ticker) ?? sec.get(ticker) ?? sec.get(ticker.replace(".", "-")) ?? (printed && (companyInAsset(printed) || ticker));
    if (name) names.set(ticker, name);
  }
  return names;
}

export async function persistPoliticianFiling(opts: {
  queueId: string;
  url: string;
  chamber: Chamber;
  source: PoliticianPtrSource;
  is_amendment?: boolean;
  promptVersion: string;
  model: string | null;
  contentSha256: string;
  filing: PoliticianFiling;
  entry: ExploreWatchlistCatalogEntry;
}): Promise<string[]> {
  const { entry, queueId, url, chamber, source, promptVersion, model, contentSha256, filing } = opts;
  if (isOlderThanRetentionWindow(filing.filed_at)) {
    console.info("[retention] skip politician filing outside 2y window", filing.filed_at);
    return [];
  }
  if (chamber === "house" && !filing.filed_at) throw new Error("house_ptr_missing_signature_date");
  const reportable = filterReportableStockTransactions(filing.transactions);
  if (!reportable.length) return [];
  const sec = await getSecTickerTitleMap();
  if (!sec.size) throw new Error("sec_ticker_list_unavailable");
  const txP = reportable.map((t) => (t.ticker ? { ...t, ticker: currentTicker(t.ticker.trim().toUpperCase(), t.asset_name ?? "", sec) } : t));

  const names = await stockNames(txP, sec);
  const byTicker = new Map<string, PoliticianTxn[]>();
  for (const t of txP) {
    const ticker = String(t?.ticker ?? "").trim().toUpperCase();
    if (!ticker) continue;
    if (!names.has(ticker)) {
      console.warn(`[politicians] unknown ticker left out: ${ticker} (${t.asset_name}) ${url}`);
      continue;
    }
    const arr = byTicker.get(ticker) ?? [];
    arr.push(t);
    byTicker.set(ticker, arr);
  }
  if (!byTicker.size) return [];

  const parsedIds: string[] = [];
  const filerName = String(filing.filer?.name ?? "").trim();
  const filer = await ensureTrackedFiler({
    filerType: "politician",
    entry,
    rawName: filerName,
    detail: chamber,
    detailSecondary: filing.filer?.state_district ?? null,
  });
  const committee = (await lookupPoliticianCommittee(filerName)) || null;

  for (const [ticker, txs] of byTicker.entries()) {
    const docSha = `${contentSha256}:${ticker}`;
    txs.sort((a, b) => String(b?.notification_date ?? "").localeCompare(String(a?.notification_date ?? "")));

    const filingAt = formatIso(filing.filed_at);
    const worksheet_rows = txs.map((t) => {
      const amt = parseUsdAmountRange(t?.amount_range ?? null);
      return {
        key: filerName,
        chamber,
        ts: formatIso(t?.transaction_date) ?? formatIso(t?.notification_date) ?? filingAt,
        reported_at: formatIso(t?.notification_date),
        transaction_type: t?.transaction_type ?? null,
        owner: t?.owner ?? null,
        amount_range: amt.raw,
        amount_usd_mid: amt.mid,
        amount_usd_low: amt.low,
        amount_usd_high: amt.high,
        asset_name: t?.asset_name ? /\[(ST|OP)\]/.test(t.asset_name) ? t.asset_name : t.asset_name+(t.asset_type==='ST'?' [ST]':t.asset_type==='OP'?' [OP]':'') : null,
        ticker,
        description: t?.description ?? null,
      };
    });

    const sumMid = worksheet_rows.reduce((a: number, r: any) => a + (Number(r?.amount_usd_mid ?? 0) || 0), 0);
    const feedLabel = sumMid > 0 ? `${Math.round(sumMid)} (${worksheet_rows.length})` : `(${worksheet_rows.length})`;
    const feedAt =
      formatIso(filing.filed_at) ??
      formatIso(txs[0]?.notification_date) ??
      formatIso(txs[0]?.transaction_date) ??
      new Date().toISOString();

    const issuer = await ensureIssuer({
      ticker,
      name: names.get(ticker)!,
      preserveName: true,
    });

    const filingId = await insertFiling({
      queueId,
      sourceType: source,
      feedKind: "politicians",
      form: filing.is_amendment ? "PTR/A" : "PTR",
      issuerId: issuer.id,
      url,
      pdfUrl: url,
      accessionNo: stripNullBytes(filing.filing_id),
      title: feedLabel,
      sourceKey: "PTR",
      analysis: stripNullBytes(
        Array.isArray(filing.context_sentences)
          ? filing.context_sentences.map((s) => String(s)).filter(Boolean)[0] ?? feedLabel
          : feedLabel,
      ),
      filedAt: formatIso(filing.filed_at),
      eventAt: feedAt,
      contentSha256: docSha,
    });

    const txnRows = [];
    for (const r of worksheet_rows) {
      if (!r.ts) continue;
      txnRows.push({
        filerId: filer.id,
        chamber,
        committee: stripNullBytes(committee),
        transactionType: r.transaction_type ? stripNullBytes(String(r.transaction_type)) : null,
        amountUsd: r.amount_usd_mid != null ? Number(r.amount_usd_mid) : null,
        amountUsdMid: r.amount_usd_mid != null ? Number(r.amount_usd_mid) : null,
        amountRange: r.amount_range ? stripNullBytes(String(r.amount_range)) : null,
        assetName: r.asset_name ? stripNullBytes(String(r.asset_name)) : null,
        description: r.description ? stripNullBytes(String(r.description)) : null,
        transactionAt: String(r.ts),
      });
    }
    await replacePoliticianTransactions(filingId, issuer.id, txnRows);
    await upsertFeedEntry({
      feedKind: "politicians",
      issuerId: issuer.id,
      filingId,
      feedAt,
      feedLabel,
      todayCount: txnRows.length,
    });
    parsedIds.push(filingId);
  }

  return parsedIds;
}

/** White House reports are often scans. House reports on paper have seven-digit numbers, filed online eight. */
const isScan = (row: string) => `(${row}.source_type = 'oge_278t' OR (${row}.source_type = 'house_ptr' AND ${row}.url ~ '/[89][0-9]{6}[.]pdf$'))`;

/** Workers pick one after the other. Picking at the same instant, two would each see a free slot for a scan. */
let lastPick: Promise<unknown> = Promise.resolve();
function pickNext() {
  const mine = lastPick.then(() =>
    db.one<{ id: string; url: string; source_type: string }>(
      `
      UPDATE document_queue
      SET status = 'parsing', updated_at = now()
      WHERE id = (
        SELECT id
        FROM document_queue
        WHERE status IN ('ready_to_parse', 'queued', 'failed')
          AND source_type IN ('house_ptr', 'senate_ptr', 'oge_278t')
          AND (next_attempt_at IS NULL OR next_attempt_at <= now())
          -- Scans take minutes: one White House report and one paper House report at a time, and the others go on.
          -- A reader reports every minute, so an older mark is left from a restart.
          AND (NOT ${isScan("document_queue")} OR NOT EXISTS (
            SELECT 1 FROM document_queue o WHERE o.source_type = document_queue.source_type AND o.status = 'parsing' AND o.updated_at > now() - interval '3 minutes' AND ${isScan("o")}))
        ORDER BY priority DESC, created_at ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING id, url, source_type
      `,
      [],
    ),
  );
  lastPick = mine.catch(() => {});
  return mine;
}

export async function parseNextPoliticiansQueueItem(): Promise<ParseNextResult> {
  const next = await pickNext();
  if (!next) return { processed: false, reason: "no_work" };

  const queueId = next.id;
  const url = next.url;
  const source = String(next.source_type ?? "").trim() as PoliticianPtrSource;
  const chamber = chamberForSource(source);
  // Long scanned reports must not be reclaimed while their OCR is still running.
  const heartbeat=setInterval(()=>void db.query("UPDATE document_queue SET updated_at=now() WHERE id=$1 AND status='parsing'",[queueId]).catch(()=>{}),60000);
  try {
    const loaded =
      source === "senate_ptr"
        ? await loadSenateFiling(url)
        : source === "oge_278t"
          ? await loadOge278tFiling(url)
          : await loadHouseFiling(url);
    const { contentSha256, filing, model } = loaded;

    // Use filings_url_idx — one PTR URL fans out to many `${sha}:${ticker}` rows.
    const existing = await db.one<{ id: string }>(
      `SELECT id FROM filings WHERE url = $1 LIMIT 1`,
      [url],
    );
    if (existing?.id) {
      await markQueueParsed(queueId, "duplicate_sha");
      logParseOutcome({
        source_type: source,
        queue_id: queueId,
        outcome: "parsed",
        path: `deterministic/${source}`,
        llm_used: false,
        note: "duplicate_sha",
      });
      return { processed: true, queue_id: queueId, parsed_ids: [existing.id], ticker_count: 1 };
    }

    const txRows = filterReportableStockTransactions(filing.transactions);
    if (!txRows.length) {
      await markQueueDead(queueId, "skipped_no_reportable_transactions");
      logParseOutcome({
        source_type: source,
        queue_id: queueId,
        outcome: "skipped",
        path: `deterministic/${source}`,
        skip_reason: "no_reportable_transactions",
        llm_used: false,
      });
      return { processed: false, reason: "skipped", queue_id: queueId, skip_reason: "no_reportable_transactions" };
    }

    const filerName = String(filing.filer?.name ?? "").trim();
    if (!filerName) {
      await markQueueDead(queueId, "skipped_missing_filer_name");
      logParseOutcome({
        source_type: source,
        queue_id: queueId,
        outcome: "skipped",
        path: `deterministic/${source}`,
        skip_reason: "missing_filer_name",
        llm_used: false,
      });
      return { processed: false, reason: "skipped", queue_id: queueId, skip_reason: "missing_filer_name" };
    }

    const entry = trackedPolitician(filerName);
    if (!entry) {
      // Its own reason, because the list named someone we track: queueing it again would never end.
      await markQueueDead(queueId, `skipped_other_filer:${filerName}`);
      logParseOutcome({
        source_type: source,
        queue_id: queueId,
        outcome: "skipped",
        path: `deterministic/${source}`,
        skip_reason: "outside_tracked_universe",
        llm_used: false,
      });
      return { processed: false, reason: "skipped", queue_id: queueId, skip_reason: "outside_tracked_universe" };
    }

    const parsedIds = await persistPoliticianFiling({
      queueId,
      url,
      chamber,
      source,
      promptVersion: promptVersionForSource(source),
      model,
      contentSha256,
      filing,
      entry,
    });

    if (!parsedIds.length) {
      await markQueueDead(queueId, "skipped_missing_tickers_or_filer");
      logParseOutcome({
        source_type: source,
        queue_id: queueId,
        outcome: "skipped",
        path: `deterministic/${source}`,
        skip_reason: "missing_tickers_or_filer",
        llm_used: false,
      });
      return { processed: false, reason: "skipped", queue_id: queueId, skip_reason: "missing_tickers" };
    }

    await markQueueParsed(queueId);
    logParseOutcome({
      source_type: source,
      queue_id: queueId,
      outcome: "parsed",
      path: `deterministic/${source}`,
      llm_used: false,
      ticker_count: parsedIds.length,
    });
    return { processed: true, queue_id: queueId, parsed_ids: parsedIds, ticker_count: parsedIds.length };
  } catch (err: any) {
    const msg = String(err?.message ?? err);
    // Permanent poison — don't burn retries on broken unicode payloads.
    if (/poison_|house_ptr_low_confidence|house_ptr_unreadable_scan|house_not_ptr_financial|oge_278t_low_confidence/i.test(msg)) {
      await markQueueDead(queueId, msg.slice(0, 2000));
      logParseOutcome({
        source_type: source,
        queue_id: queueId,
        outcome: "dead",
        error: msg.slice(0, 200),
        llm_used: false,
      });
      return { processed: false, reason: "busy", queue_id: queueId };
    }
    await failQueueWithBackoff(queueId, err);
    logParseOutcome({
      source_type: source,
      queue_id: queueId,
      outcome: "failed",
      error: msg.slice(0, 200),
      llm_used: false,
    });
    return { processed: false, reason: "busy", queue_id: queueId };
  } finally {clearInterval(heartbeat);}
}
