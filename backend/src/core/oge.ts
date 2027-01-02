/** White House and agency stock reports (OGE Form 278-T), from the public index of the Office of Government Ethics. */
const OGE_API = "https://extapps2.oge.gov/201/Presiden.nsf/API.xsp/v3/rest";
/** The index never returns more than this, whatever is asked. */
const PAGE = 100;

export type Oge278tListing = { pdf_url: string; name: string };
type OgeRow = { type?: string; name?: string };

/** Only transaction reports with a file to download. Others say "Request this Document". */
export function parseOgeRow(row: OgeRow): Oge278tListing | null {
  const type = String(row.type ?? "");
  const href = type.match(/href=['"]([^'"]+\.pdf)['"]/i)?.[1];
  if (!href || !/278\s*Transaction|278[\s-]*T(?!\s*(?:ermin|ransition|erm))/i.test(type)) return null;
  let pdf_url = href;
  try {
    pdf_url = decodeURI(href);
  } catch {
    // keep the link as it was written
  }
  return { pdf_url, name: String(row.name ?? "").trim() };
}

/** Every transaction report filed under this family name. The index ignores requests to sort by date, so we search. */
export async function listOge278tPdfs(familyName: string): Promise<Oge278tListing[]> {
  const rows: OgeRow[] = [];
  for (let start = 0; start < 2000; start += PAGE) {
    const query = new URLSearchParams({ start: String(start), length: String(PAGE), "search[value]": familyName });
    const r = await fetch(`${OGE_API}?${query}`, {
      headers: { "user-agent": "kensigline/0.1 (+politicians-oge)", accept: "application/json" },
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`oge_api_failed_${r.status}`);
    const page: any = await r.json();
    // A moved index answers with a web page or an empty object. Zero matches still come with a total.
    if (!Array.isArray(page?.data) || !(Number(page.recordsTotal) > 0)) throw new Error("oge_api_changed");
    rows.push(...page.data);
    if (page.data.length < PAGE || rows.length >= Number(page.recordsFiltered)) break;
  }
  return rows.flatMap((row) => parseOgeRow(row) ?? []);
}
