/** Invented filings for tests and local previews. Never load this into a real database. */
import { db } from "../core/db.js";

const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();

type Row = {
  filer: string;
  ticker: string;
  type: string;
  traded: number;
  filed: number | null;
  stored?: number;
  amount?: number;
  range?: string;
  shares?: number;
  asset?: string;
  filing?: string;
};

const FILERS: [slug: string, name: string, kind: "politician" | "insider" | "institution"][] = [
  ["hon-nancy-pelosi", "Hon. Nancy Pelosi", "politician"],
  ["nancy-pelosi", "Nancy Pelosi", "politician"],
  ["josh-gottheimer", "Josh Gottheimer", "politician"],
  ["huang-jen-hsun", "HUANG JEN HSUN", "insider"],
  ["cook-timothy-d", "COOK TIMOTHY D", "insider"],
  ["berkshire-hathaway", "Berkshire Hathaway", "institution"],
  ["random-person", "Random Person", "insider"],
];
const ISSUERS: [ticker: string, name: string][] = [
  ["NVDA", "FIRST TRUST MANAGED MUNICIPAL ETF"],
  ["AAPL", "Apple Inc."],
  ["GOOGL", "Alphabet Inc."],
  ["PANW", "Palo Alto Networks, Inc."],
  ["SPY", "SPDR S&P 500 ETF Trust"],
];

const ROWS: Row[] = [
  { filer: "hon-nancy-pelosi", ticker: "NVDA", type: "P", traded: 40, filed: 5, range: "$1,000,001 - $5,000,000", asset: "NVIDIA Corporation - Common Stock (NVDA) [OP]" },
  { filer: "nancy-pelosi", ticker: "GOOGL", type: "P", traded: 60, filed: 30, range: "$500,001 - $1,000,000", asset: "Alphabet Inc. (GOOGL) [ST]" },
  { filer: "nancy-pelosi", ticker: "PANW", type: "S (partial)", traded: 200, filed: 180, range: "$100,001 - $250,000", asset: "Palo Alto (PANW) [ST]" },
  { filer: "josh-gottheimer", ticker: "NVDA", type: "S", traded: 20, filed: 3, range: "$1,001 - $15,000", asset: "NVIDIA (NVDA) [ST]" },
  { filer: "huang-jen-hsun", ticker: "NVDA", type: "S", traded: 4, filed: 2, amount: 1_000_000, shares: 7_000, filing: "tranches" },
  { filer: "huang-jen-hsun", ticker: "NVDA", type: "S", traded: 4, filed: 2, amount: 2_500_000, shares: 17_000, filing: "tranches" },
  { filer: "huang-jen-hsun", ticker: "NVDA", type: "S", traded: 1, filed: 0.1, stored: 0.1, amount: 9_999_999, shares: 70_000 },
  { filer: "cook-timothy-d", ticker: "AAPL", type: "S", traded: 12, filed: 10, amount: 4_100_000, shares: 20_000 },
  { filer: "berkshire-hathaway", ticker: "AAPL", type: "Reduced stake", traded: 90, filed: 45, amount: 60_000_000_000, shares: 280_000_000 },
  { filer: "berkshire-hathaway", ticker: "GOOGL", type: "New position", traded: 90, filed: 45, amount: 4_300_000_000, shares: 17_800_000 },
  { filer: "random-person", ticker: "AAPL", type: "P", traded: 3, filed: 2, amount: 50_000_000, shares: 200_000 },
];

const TABLES = { politician: "politician", insider: "insider", institution: "institution" } as const;
const SOURCES = { politician: "house_ptr", insider: "sec_form4", institution: "sec_13f" } as const;

export async function loadSampleData(): Promise<void> {
  const filers = new Map<string, { id: string; kind: (typeof FILERS)[number][2] }>();
  for (const [slug, name, kind] of FILERS) {
    const row = await db.query<{ id: string }>(
      `INSERT INTO filers (filer_type, display_name, slug) VALUES ($1::filer_type, $2, $3)
       ON CONFLICT (slug) DO UPDATE SET display_name = EXCLUDED.display_name RETURNING id`,
      [kind, name, slug],
    );
    filers.set(slug, { id: row[0]!.id, kind });
  }
  const issuers = new Map<string, string>();
  for (const [ticker, name] of ISSUERS) {
    const row = await db.query<{ id: string }>(
      `INSERT INTO issuers (ticker, name) VALUES ($1, $2) ON CONFLICT (ticker) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
      [ticker, name],
    );
    issuers.set(ticker, row[0]!.id);
    await db.query(`INSERT INTO companies (ticker, name) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [ticker, name]);
  }
  const shared = new Map<string, string>();
  for (const row of ROWS) {
    await insertFiling(row, filers.get(row.filer)!, issuers.get(row.ticker)!, shared);
  }
}

/** A filing that has just been stored, for alert tests. */
export async function addFreshFiling(filerSlug: string, ticker: string, storedMinutesAgo = 1, filedDaysAgo?: number): Promise<void> {
  const filer = await db.oneApi<{ id: string; kind: Row["filer"] }>(
    `SELECT id::text, filer_type::text AS kind FROM filers WHERE slug = $1`,
    [filerSlug],
  );
  const issuer = await db.oneApi<{ id: string }>(`SELECT id::text FROM issuers WHERE ticker = $1`, [ticker]);
  const stored = storedMinutesAgo / 1440;
  await insertFiling(
    { filer: filerSlug, ticker, type: "P", traded: 9, filed: filedDaysAgo ?? stored, stored, range: "$15,001 - $50,000", amount: 30_000, asset: `${ticker} [ST]` },
    filer as any,
    issuer!.id,
    new Map(),
  );
}

async function insertFiling(
  row: Row,
  filer: { id: string; kind: (typeof FILERS)[number][2] },
  issuerId: string,
  shared: Map<string, string>,
) {
  let filingId = row.filing ? shared.get(row.filing) : undefined;
  if (!filingId) {
    const filing = await db.query<{ id: string }>(
      `INSERT INTO filings (source_type, issuer_id, url, filed_at, event_at, parsed_at)
       VALUES ($1, $2, 'https://www.sec.gov/Archives/edgar/data/1/000000000026000001/index.json', $3, $4, $5) RETURNING id`,
      [
        SOURCES[filer.kind],
        issuerId,
        row.filed == null ? null : ago(row.filed),
        ago(row.traded),
        ago(row.stored ?? Math.max(row.filed ?? row.traded, 1.5)),
      ],
    );
    filingId = filing[0]!.id;
    if (row.filing) shared.set(row.filing, filingId);
  }
  const base = [filingId, issuerId, filer.id, ago(row.traded)];
  const table = `${TABLES[filer.kind]}_transactions`;
  if (filer.kind === "insider") {
    await db.query(
      `INSERT INTO ${table} (filing_id, issuer_id, filer_id, transaction_at, role, transaction_code, amount_usd, shares)
       VALUES ($1,$2,$3,$4,'CEO',$5,$6,$7)`,
      [...base, row.type, row.amount ?? null, row.shares ?? null],
    );
  } else if (filer.kind === "politician") {
    await db.query(
      `INSERT INTO ${table} (filing_id, issuer_id, filer_id, transaction_at, chamber, transaction_type, amount_range, asset_name)
       VALUES ($1,$2,$3,$4,'House',$5,$6,$7)`,
      [...base, row.type, row.range ?? null, row.asset ?? null],
    );
  } else {
    await db.query(
      `INSERT INTO ${table} (filing_id, issuer_id, filer_id, transaction_at, activity, amount_usd, shares, instrument_type, data_quality_version)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'shares',1)`,
      [...base, row.type, row.amount ?? null, row.shares ?? null],
    );
  }
}

/** A year and a half of straight-line prices, so expected returns are easy to work out by hand. */
export async function loadSamplePrices(): Promise<void> {
  const endPrice: Record<string, number> = { SPY: 110, NVDA: 180, AAPL: 90, GOOGL: 150, PANW: 105 };
  const days = Array.from({ length: 560 }, (_, i) => new Date(Date.now() - (560 - i) * DAY)).filter((d) => d.getUTCDay() % 6 !== 0);
  for (const [ticker, end] of Object.entries(endPrice)) {
    const bars = days.map((d, i) => ({ day: d.toISOString().slice(0, 10), close: 100 + ((end - 100) * i) / (days.length - 1) }));
    await db.query(
      `INSERT INTO disclosure_price_history (ticker, provider, basis, as_of_day, bars) VALUES ($1, 'test', 'split_adjusted_close', $2, $3::jsonb)
       ON CONFLICT (ticker) DO UPDATE SET as_of_day = EXCLUDED.as_of_day, bars = EXCLUDED.bars`,
      [ticker, bars.at(-1)!.day, JSON.stringify(bars)],
    );
  }
}
