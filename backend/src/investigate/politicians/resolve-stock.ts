/** How brokers shorten company names on statements, and the words the SEC's list leaves out or writes differently. */
const LONG: Record<string, string> = {
  HLDGS: "HOLDINGS", HLDG: "HOLDING", INTL: "INTERNATIONAL", INDS: "INDUSTRIES", PRODS: "PRODUCTS", BLDG: "BUILDING", TR: "TRUST", MTG: "MORTGAGE", CTRS: "CENTERS", CTR: "CENTER",
  GRP: "GROUP", NATL: "NATIONAL", NAT: "NATURAL", RES: "RESOURCES", SVCS: "SERVICES", SVC: "SERVICE", SYS: "SYSTEMS", TECH: "TECHNOLOGY", PPTYS: "PROPERTIES", PPTY: "PROPERTY",
  FINL: "FINANCIAL", MGMT: "MANAGEMENT", LABS: "LABORATORIES", MATLS: "MATERIALS", ENTMT: "ENTERTAINMENT", AMER: "AMERICA", MFG: "MANUFACTURING", RLTY: "REALTY", MACHS: "MACHINES",
  CHEM: "CHEMICAL", MED: "MEDICAL", ELEC: "ELECTRIC", UTILS: "UTILITIES", AWYS: "AIRWAYS", PTS: "PARTS", WHSE: "WAREHOUSE", RUBR: "RUBBER", INVT: "INVESTMENT", CONSTR: "CONSTRUCTION",
  ELECTRS: "ELECTRONICS", GEN: "GENERAL", ACCEP: "ACCEPTANCE", UN: "UNION", SEMICOND: "SEMICONDUCTOR",
};
const IGNORED = /^(INCORPORATED|INC|CORPORATION|CORP|COMPANY|COMPANIES|COS|CO|PLC|PIC|LTD|LIMITED|LLC|LP|NV|SA|THE|NEW|DEL|DE|IRELAND|REIT|COMMON|STOCK|MD|NY|TX|CLASS|CL|CLA|CLB|CLC|CIA|A|B|C|F|EQUITY|SERIES|MICH|MASS|SHS|ORD)$/;

const normalize = (name: string) =>
  name
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/\.COM\b/g, " COM")
    .replace(/['’.]/g, "")
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .map((word) => LONG[word] ?? word)
    .filter((word) => word && !IGNORED.test(word))
    .join(" ");

/** Notes that trade under the company's own name but are not its stock. */
const NOTES = new Set(["METAM", "CCZ", "TBB", "TBC", "VYLD", "AMJB", "GOOGN", "GOOGM", "DUKB", "KMPB"]);

/** A company's own stock. Its preferred shares and notes are listed under the same name, as in BA and BA-PA. */
function ownStock(tickers: string[], asset: string): string | null {
  const common = tickers.filter((t) => !/-P[A-Z]*$|-W[ST]*$/.test(t) && !NOTES.has(t));
  if (common.length === 1) return common[0]!;
  if (common.length === 2 && common.includes("GOOGL") && common.includes("GOOG")) return /\bCL(ASS )?[ ]?A\b/i.test(asset) ? "GOOGL" : /\bCL(ASS )?[ ]?C\b/i.test(asset) ? "GOOG" : null;
  return null;
}

/** The listed stock with exactly this company name, once both are written the same way. */
function stocksByName(titles: Map<string, string>): (name: string) => string | null {
  const names = new Map<string, string[]>();
  for (const [ticker, title] of titles) {
    const key = normalize(title);
    names.set(key, [...(names.get(key) ?? []), ticker]);
  }
  return (name) => {
    const key = normalize(name);
    return key ? ownStock(names.get(key) ?? [], name) : null;
  };
}

/** The company in a House line, without the ticker, the kind of share, and the account text that runs into it. */
export function companyInAsset(asset: string): string {
  return asset
    .replace(/\s*\([A-Z.]+\)\s*\[(?:ST|OP)\]\s*$/, "")
    .replace(/^.*\[(?:ST|OP)\]\s*/, "")
    .replace(/^.*\bS O: .*(?:Bank of America|IRA|Account|Brokerage|Trust)\s+(?:D: Ticker \S+\s+)?/, "")
    .replace(/^(?:>\s*)?(?:TLH ADR|TACS R3K)\s+|^#\d+\s+|^D: .*$/, "")
    .replace(/[\s,-]*\b(?:Class [A-C] )?(?:Common Stock|Capital Stock|Ordinary Shares?|American Depositary).*$/i, "")
    .trim();
}

/** A company can change its ticker, as FB became META, and reports keep printing the old one for years. */
export function currentTicker(ticker: string, asset: string, titles: Map<string, string>): string {
  if (titles.has(ticker) || titles.has(ticker.replace(".", "-"))) return ticker;
  return stocksByName(titles)(companyInAsset(asset)) ?? ticker;
}

/** Exact names only, after writing both the same way, and only when one listed stock has that name. Nothing is guessed. */
export function resolveStockNames<T extends { ticker: string | null; asset_name: string | null; asset_type: string | null }>(rows: T[], titles: Map<string, string>): T[] {
  const stock = stocksByName(titles);
  return rows.map((row) => {
    if (row.ticker || !row.asset_name || /\b(bond|note|due|treasury|municipal|debenture|option|warrant|fund|ETF|preferred|pfd)\b|%/i.test(row.asset_name)) return row;
    const ticker = stock(row.asset_name);
    return ticker ? { ...row, ticker, asset_type: "ST", asset_name: `${row.asset_name} [ST]` } : row;
  });
}
