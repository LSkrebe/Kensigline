function stripLegalNoise(name: string) {
  return String(name ?? "")
    .trim()
    .replace(/\s+common\s+stock$/i, "")
    .replace(/\s+class\s+[a-z0-9]+$/i, "")
    .trim();
}

const TITLE_SMALL_WORDS = new Set(["of", "the", "and", "or", "in", "for", "a", "an", "to", "at", "by", "on"]);
/** Short words that are not initials, so "CAPITAL ONE" does not stay "Capital ONE". */
const SHORT_WORDS = new Set("air arm big car co com day eli gas new old oil one sun the tru van inc ltd plc".split(" "));
const BRANDS: Record<string, string> = {
  jpmorgan: "JPMorgan",
  l3harris: "L3Harris",
  mccormick: "McCormick",
  mclennan: "McLennan",
  "s&p": "S&P",
};
const LEGAL_ENDING = /[\s,]+(?:DEL|NEW|COM|PLC IRELAND|PLC|CORP(?:ORATION)?\.?|INC(?:ORPORATED)?\.?|LTD\.?|LIMITED|LLC\.?|(?<!&\s*)CO\.?)$/i;

function titleWord(word: string, i: number): string {
  const lower = word.toLowerCase();
  if (BRANDS[lower]) return BRANDS[lower]!;
  if (i > 0 && TITLE_SMALL_WORDS.has(lower)) return lower;
  if (/^[A-Z]\.?[A-Z]\.?$/.test(word) && !SHORT_WORDS.has(lower)) return word;
  if (word.length <= 3 && /^[A-Z]+$/.test(word) && !SHORT_WORDS.has(lower)) return word;
  return lower.replace(/(^|-)([a-z])/g, (_, dash: string, c: string) => dash + c.toUpperCase());
}

/** SEC legal title → readable company label: "VERISIGN INC/CA" → "Verisign", "DELTA AIR LINES, INC." → "Delta Air Lines". */
export function formatCompanyDisplayName(name: string): string {
  // The SEC marks same-named companies with a state or "/NEW/" at the end.
  let s = stripLegalNoise(String(name ?? "").replace(/&amp;/gi, "&").trim())
    .replace(/\s*\/\s*(?:[A-Z]{2,3}\s*\/?)?\s*$/i, "")
    .trim();
  if (!s) return s;
  const letters = s.replace(/[^A-Za-z]/g, "");
  const upperLetters = letters.replace(/[^A-Z]/g, "").length;
  const secStyle = letters.length > 0 && upperLetters / letters.length >= 0.8;
  if (!secStyle) return s;
  if (/^[A-Z]+ COM(?: INC\.?)?$/.test(s)) return `${titleWord(s.split(" ")[0]!, 0)}.com`;
  for (let i = 0; i < 4 && LEGAL_ENDING.test(s); i++) s = s.replace(LEGAL_ENDING, "").trim();
  s = s.replace(/[\s,\-/]+$/, "");
  return s.split(/\s+/).map(titleWord).join(" ");
}

function isTickerPlaceholderName(name: string, ticker: string) {
  const n = stripLegalNoise(name).toUpperCase();
  const t = String(ticker ?? "").trim().toUpperCase();
  return !n || n === t;
}

/** Reject PTR worksheet blobs, IRA lines, and other non-issuer labels. */
export function isPlausibleCompanyDisplayName(name: string, ticker: string): boolean {
  const n = stripLegalNoise(String(name ?? "").trim());
  if (!n || isTickerPlaceholderName(n, ticker)) return false;
  if (n.length > 72) return false;
  if (/->|⇒|=>|→/.test(n)) return false;
  if (/\b(LOCATION|DESCRIPTION|Dividends|Real estate|Agency Account|Rent None)\b/i.test(n)) return false;
  if (/\bIRa\b/i.test(n)) return false;
  if (/g f e d c/i.test(n)) return false;
  if (/\[[A-Z]{1,5}\]/.test(n)) return false;
  if ((n.match(/\s+/g) ?? []).length >= 9) return false;
  if (/\$\d/.test(n)) return false;
  if (/\b(owner\s+asset|transaction\s+type|notification\s+date|amount\s+cap)\b/i.test(n)) return false;
  if (/\bclerk\s+of\s+the\s+house\b/i.test(n)) return false;
  if (/\blegislative\s+resource\b/i.test(n)) return false;
  if (/^id\s+owner\b/i.test(n)) return false;
  if (/^[a-z]/.test(n)) return false;
  return true;
}

/** Merge PDF line-break splits like "D evon" → "Devon". */
function mergeSplitFlowAssetWords(text: string): string {
  return String(text ?? "").replace(/\b([A-Z])\s+([a-z][a-z]+)\b/g, "$1$2");
}

/** PTR / flow worksheet asset label → issuer display name when possible. */
export function issuerNameFromFlowAsset(asset: string | null | undefined, ticker: string): string | null {
  let s = mergeSplitFlowAssetWords(String(asset ?? "").trim());
  if (!s) return null;
  s = s.replace(/\s+[EF]\s+[FS]\s*:.*$/i, "").trim();
  s = s.replace(/\s+New\s+O:.*$/i, "").trim();
  const parenLead = s.match(/^(.+?)\s*\([A-Z]{1,6}(?:\.[A-Z])?\)/);
  if (parenLead?.[1]) s = parenLead[1].trim();
  s = s.replace(/\s*[\(\[][^\)\]]*[\)\]]\s*$/g, "").trim();
  s = s.replace(/\s*-\s*common stock.*$/i, "").trim();
  s = s.replace(/\s+common stock.*$/i, "").trim();
  s = s.replace(/\s+ordinary shares.*$/i, "").trim();
  s = s.replace(/\s+class\s+[a-z0-9]+.*$/i, "").trim();
  const cleaned = stripLegalNoise(s);
  if (!cleaned || !isPlausibleCompanyDisplayName(cleaned, ticker)) return null;
  return cleaned;
}

export function collectAssetNamesFromClusterData(data: unknown, ticker: string): string[] {
  const rows = Array.isArray((data as { cluster?: { worksheet_rows?: unknown[] } } | null)?.cluster?.worksheet_rows)
    ? (data as { cluster: { worksheet_rows: unknown[] } }).cluster.worksheet_rows
    : [];
  const out: string[] = [];
  for (const raw of rows) {
    const r = raw as { asset_name?: string | null; description?: string | null };
    const fromAsset = issuerNameFromFlowAsset(r?.asset_name, ticker);
    if (fromAsset) out.push(fromAsset);
    const fromDesc = issuerNameFromFlowAsset(r?.description, ticker);
    if (fromDesc) out.push(fromDesc);
  }
  return out;
}

/** Research FEED + paper header: DB / SEC legal name only (never PTR asset blobs). */
export function resolveResearchFeedCompanyName(
  ticker: string,
  dbName: string | null | undefined,
  ...fallbacks: Array<string | null | undefined>
): string {
  const t = String(ticker ?? "").trim().toUpperCase();
  for (const raw of [dbName, ...fallbacks]) {
    const candidate = stripLegalNoise(String(raw ?? "").trim());
    if (candidate && isPlausibleCompanyDisplayName(candidate, t)) {
      return formatCompanyDisplayName(candidate);
    }
  }
  return t;
}

/** Investigate FEED: DB name, SEC title, issuer JSON — not raw PTR asset text. */
export function resolveInvestigateFeedCompanyName(
  ticker: string,
  dbName: string | null | undefined,
  secTitle: string | null | undefined,
  issuerJsonName: string | null | undefined,
): string {
  return resolveResearchFeedCompanyName(ticker, secTitle ?? null, dbName, issuerJsonName);
}
