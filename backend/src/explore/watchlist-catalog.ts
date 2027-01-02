/** Curated explore universe — must stay aligned with frontend exploreWatchlistCatalog.js. */
export type ExploreWatchlistCatalogEntry = {
  id: string;
  name: string;
  slugs: string[];
  mode: "politicians" | "institutions" | "insiders";
  matchNames: string[];
  /** SEC filer ids. Company insiders and funds are recognised by these, never by name. */
  ciks?: string[];
};

/** Default tracked universe — politicians, insiders, active managers (no index books). */
export const EXPLORE_WATCHLIST_CATALOG: ExploreWatchlistCatalogEntry[] = [
  {
    id: "nancy-pelosi",
    name: "Nancy Pelosi",
    slugs: ["nancy-pelosi", "hon-nancy-pelosi", "the-honorable-nancy-pelosi"],
    mode: "politicians",
    matchNames: ["Hon. Nancy Pelosi", "Nancy Pelosi", "The Honorable Nancy Pelosi"],
  },
  {
    id: "josh-gottheimer",
    name: "Josh Gottheimer",
    slugs: ["josh-gottheimer", "hon-josh-gottheimer"],
    mode: "politicians",
    matchNames: ["Josh Gottheimer", "Joshua Gottheimer"],
  },
  {
    id: "donald-trump",
    name: "Donald Trump",
    slugs: ["donald-trump", "donald-j-trump", "trump"],
    mode: "politicians",
    matchNames: ["Donald Trump", "Donald J Trump", "Donald J. Trump", "Trump, Donald"],
  },
  {
    id: "april-mcclain-delaney",
    name: "April McClain Delaney",
    slugs: ["april-mcclain-delaney", "hon-april-mcclain-delaney"],
    mode: "politicians",
    matchNames: ["April McClain Delaney", "Hon. April McClain Delaney", "McClain Delaney, Hon. April"],
  },
  {
    id: "gilbert-cisneros",
    name: "Gilbert Cisneros",
    slugs: ["gilbert-cisneros", "hon-gilbert-cisneros"],
    mode: "politicians",
    matchNames: ["Gilbert Cisneros", "Gilbert R. Cisneros"],
  },
  {
    id: "lisa-mcclain",
    name: "Lisa McClain",
    slugs: ["lisa-mcclain", "hon-lisa-mcclain"],
    mode: "politicians",
    matchNames: ["Lisa McClain", "Hon. Lisa McClain"],
  },
  {
    id: "tommy-tuberville",
    name: "Tommy Tuberville",
    slugs: ["tommy-tuberville", "mr-thomas-h-tuberville", "thomas-tuberville"],
    mode: "politicians",
    matchNames: ["Mr. Thomas H Tuberville", "Thomas H Tuberville", "Thomas Tuberville", "Tommy Tuberville"],
  },
  {
    id: "dan-crenshaw",
    name: "Dan Crenshaw",
    slugs: ["dan-crenshaw", "hon-daniel-crenshaw", "daniel-crenshaw"],
    mode: "politicians",
    matchNames: ["Dan Crenshaw", "Daniel Crenshaw", "Hon. Daniel Crenshaw"],
  },
  {
    id: "jefferson-shreve",
    name: "Jefferson Shreve",
    slugs: ["jefferson-shreve", "hon-jefferson-shreve"],
    mode: "politicians",
    matchNames: ["Jefferson Shreve", "Hon. Jefferson Shreve", "Shreve, Hon. Jefferson"],
  },
  {
    id: "jared-moskowitz",
    name: "Jared Moskowitz",
    slugs: ["jared-moskowitz", "hon-jared-moskowitz"],
    mode: "politicians",
    matchNames: ["Jared Moskowitz", "Hon. Jared Moskowitz", "Moskowitz, Hon. Jared"],
  },
  {
    id: "marjorie-taylor-greene",
    name: "Marjorie Taylor Greene",
    slugs: ["marjorie-taylor-greene", "hon-marjorie-taylor-greene", "hon-marjorie-taylor-mrs-greene", "mrs-marjorie-taylor-greene", "greene-marjorie-taylor"],
    mode: "politicians",
    matchNames: ["Marjorie Taylor Greene", "Hon. Marjorie Taylor Greene", "Greene, Hon. Marjorie Taylor"],
  },
  {
    id: "markwayne-mullin",
    name: "Markwayne Mullin",
    slugs: ["markwayne-mullin", "the-honorable-markwayne-mullin"],
    mode: "politicians",
    matchNames: ["The Honorable Markwayne Mullin", "Markwayne Mullin"],
  },
  {
    id: "daniel-goldman",
    name: "Daniel Goldman",
    slugs: ["daniel-goldman", "hon-daniel-goldman", "hon-daniel-s-goldman"],
    mode: "politicians",
    matchNames: ["Daniel Goldman", "Daniel S. Goldman", "Hon. Daniel Goldman", "Goldman, Hon. Daniel"],
  },
  {
    id: "sheldon-whitehouse",
    name: "Sheldon Whitehouse",
    slugs: ["sheldon-whitehouse", "the-honorable-sheldon-whitehouse"],
    mode: "politicians",
    matchNames: ["The Honorable Sheldon Whitehouse", "Sheldon Whitehouse"],
  },
  {
    id: "rob-bresnahan",
    name: "Rob Bresnahan",
    slugs: ["rob-bresnahan", "hon-rob-bresnahan"],
    mode: "politicians",
    matchNames: ["Rob Bresnahan", "Robert Bresnahan", "Robert P. Bresnahan"],
  },
  {
    id: "kevin-hern",
    name: "Kevin Hern",
    slugs: ["kevin-hern", "hon-kevin-hern"],
    mode: "politicians",
    matchNames: ["Kevin Hern"],
  },
  {
    id: "julia-letlow",
    name: "Julia Letlow",
    slugs: ["julia-letlow", "hon-julia-letlow"],
    mode: "politicians",
    matchNames: ["Julia Letlow", "Hon. Julia Letlow", "Letlow, Hon. Julia"],
  },
  {
    id: "john-boozman",
    name: "John Boozman",
    slugs: ["john-boozman", "the-honorable-john-boozman"],
    mode: "politicians",
    matchNames: ["The Honorable John Boozman", "John Boozman"],
  },
  {
    id: "byron-donalds",
    name: "Byron Donalds",
    slugs: ["byron-donalds", "hon-byron-donalds"],
    mode: "politicians",
    matchNames: ["Hon. Byron Donalds", "Byron Donalds"],
  },
  {
    id: "suzan-delbene",
    name: "Suzan DelBene",
    slugs: ["suzan-delbene", "hon-suzan-k-delbene"],
    mode: "politicians",
    matchNames: ["Suzan DelBene", "Suzan K. DelBene", "Hon. Suzan K. DelBene"],
  },
  {
    id: "jensen-huang",
    name: "Jensen Huang",
    slugs: ["jensen-huang", "huang-jen-hsun"],
    mode: "insiders",
    matchNames: ["HUANG JEN HSUN", "Jen-Hsun Huang", "Jensen Huang"],
    ciks: ["1197649"],
  },
  {
    id: "elon-musk",
    name: "Elon Musk",
    slugs: ["elon-musk", "musk-elon"],
    mode: "insiders",
    matchNames: ["Musk Elon", "Elon Musk"],
    ciks: ["1494730"],
  },
  {
    id: "tim-cook",
    name: "Tim Cook",
    slugs: ["tim-cook", "cook-timothy-d"],
    mode: "insiders",
    matchNames: ["COOK TIMOTHY D", "Timothy D Cook", "Tim Cook"],
    ciks: ["1214156"],
  },
  {
    id: "satya-nadella",
    name: "Satya Nadella",
    slugs: ["satya-nadella", "nadella-satya"],
    mode: "insiders",
    matchNames: ["Nadella Satya", "Satya Nadella"],
    ciks: ["1513142"],
  },
  {
    id: "mark-zuckerberg",
    name: "Mark Zuckerberg",
    slugs: ["mark-zuckerberg", "zuckerberg-mark"],
    mode: "insiders",
    matchNames: ["Mark Zuckerberg", "Zuckerberg Mark"],
    ciks: ["1548760"],
  },
  {
    id: "larry-ellison",
    name: "Larry Ellison",
    slugs: ["larry-ellison", "ellison-lawrence-joseph"],
    mode: "insiders",
    matchNames: ["Larry Ellison", "Lawrence J. Ellison", "Ellison Lawrence", "ELLISON LAWRENCE JOSEPH"],
    ciks: ["901999"],
  },
  {
    id: "lisa-su",
    name: "Lisa Su",
    slugs: ["lisa-su", "su-lisa-t"],
    mode: "insiders",
    matchNames: ["Su Lisa T", "Lisa Su", "Lisa T Su"],
    ciks: ["1405109"],
  },
  {
    id: "andy-jassy",
    name: "Andy Jassy",
    slugs: ["andy-jassy", "jassy-andrew-r", "andrew-jassy"],
    mode: "insiders",
    matchNames: ["Andy Jassy", "Andrew Jassy", "Jassy Andrew R", "Andrew R Jassy"],
    ciks: ["1374545"],
  },
  {
    id: "alex-karp",
    name: "Alex Karp",
    slugs: ["alex-karp", "karp-alexander-c", "alexander-karp"],
    mode: "insiders",
    matchNames: ["Alex Karp", "Alexander Karp", "Karp Alexander C", "Alexander C. Karp"],
    ciks: ["1823951"],
  },
  {
    id: "jamie-dimon",
    name: "Jamie Dimon",
    slugs: ["jamie-dimon", "dimon-james"],
    mode: "insiders",
    matchNames: ["DIMON JAMES", "Jamie Dimon"],
    ciks: ["1195345"],
  },
  {
    id: "mary-barra",
    name: "Mary Barra",
    slugs: ["mary-barra", "barra-mary-t"],
    mode: "insiders",
    matchNames: ["Mary Barra", "Mary T. Barra", "Barra Mary T"],
    ciks: ["1492154"],
  },
  {
    id: "colette-kress",
    name: "Colette Kress",
    slugs: ["colette-kress", "kress-colette"],
    mode: "insiders",
    matchNames: ["Colette Kress", "Kress Colette"],
    ciks: ["1588670"],
  },
  {
    id: "berkshire-hathaway",
    name: "Berkshire Hathaway",
    slugs: ["berkshire-hathaway", "berkshire-hathaway-inc", "berkshire-hathaway-inc-institution-813696"],
    mode: "institutions",
    matchNames: ["Berkshire Hathaway", "Berkshire Hathaway Inc", "Berkshire Hathaway Inc.", "BERKSHIRE HATHAWAY INC"],
    ciks: ["1067983"],
  },
  {
    id: "pershing-square",
    name: "Pershing Square",
    slugs: [
      "pershing-square",
      "pershing-square-capital-management-l-p-institution-dde950",
      "pershing-square-capital-management",
      "pershing-square-capital-management-l-p",
      "pershing-square-holdco-l-p",
      "pershing-square-inc",
    ],
    mode: "institutions",
    matchNames: ["Pershing Square", "Pershing Square Capital Management", "Pershing Square Capital Management, L.P.", "Pershing Square Inc."],
    ciks: ["1336528", "2026053"],
  },
  {
    id: "duquesne-family-office",
    name: "Duquesne Family Office",
    slugs: ["duquesne-family-office", "duquesne-family-office-llc"],
    mode: "institutions",
    matchNames: ["Duquesne Family Office", "Duquesne Family Office LLC"],
    ciks: ["1536411"],
  },
  {
    id: "appaloosa",
    name: "Appaloosa",
    slugs: ["appaloosa", "appaloosa-lp"],
    mode: "institutions",
    matchNames: ["Appaloosa", "Appaloosa Management", "Appaloosa LP"],
    ciks: ["1656456"],
  },
  {
    id: "elliott-management",
    name: "Elliott Management",
    slugs: ["elliott-management", "elliott-management-corp", "elliott-investment-management-l-p"],
    mode: "institutions",
    matchNames: ["Elliott Management", "Elliott Investment Management", "ELLIOTT MANAGEMENT CORP"],
    ciks: ["1791786", "1048445"],
  },
  {
    id: "baupost",
    name: "Baupost",
    slugs: ["baupost", "baupost-group-llc-ma", "the-baupost-group"],
    mode: "institutions",
    matchNames: ["Baupost", "The Baupost Group", "Baupost Group LLC MA", "BAUPOST GROUP LLC/MA"],
    ciks: ["1061768"],
  },
  {
    id: "viking-global",
    name: "Viking Global",
    slugs: [
      "viking-global",
      "viking-global-investors-lp",
      "viking-global-investors-lp-institution-d70de6",
    ],
    mode: "institutions",
    matchNames: ["Viking Global", "Viking Global Investors", "Viking Global Investors LP"],
    ciks: ["1103804"],
  },
  {
    id: "icahn-capital",
    name: "Icahn Capital",
    slugs: ["icahn-capital", "icahn-carl-c-institution-1589ad", "icahn-carl-c"],
    mode: "institutions",
    matchNames: ["Icahn Capital", "Carl Icahn", "Icahn Carl C", "ICAHN CARL C"],
    ciks: ["921669"],
  },
  {
    id: "debbie-wasserman-schultz",
    name: "Debbie Wasserman Schultz",
    slugs: ["debbie-wasserman-schultz", "hon-debbie-wasserman-schultz"],
    mode: "politicians",
    matchNames: ["Debbie Wasserman Schultz"],
  },
  {
    id: "scott-peters",
    name: "Scott Peters",
    slugs: ["scott-peters", "hon-scott-h-peters", "hon-scott-peters"],
    mode: "politicians",
    matchNames: ["Scott Peters", "Scott H. Peters"],
  },
  {
    id: "don-beyer",
    name: "Don Beyer",
    slugs: ["don-beyer", "hon-donald-sternoff-beyer-jr", "hon-donald-sternoff-beyer"],
    mode: "politicians",
    matchNames: ["Don Beyer", "Donald Beyer", "Donald Sternoff Beyer Jr"],
  },
  {
    id: "sheri-biggs",
    name: "Sheri Biggs",
    slugs: ["sheri-biggs", "hon-sheri-biggs"],
    mode: "politicians",
    matchNames: ["Sheri Biggs"],
  },
  {
    id: "diana-harshbarger",
    name: "Diana Harshbarger",
    slugs: ["diana-harshbarger", "hon-diana-harshbarger"],
    mode: "politicians",
    matchNames: ["Diana Harshbarger"],
  },
  {
    id: "tony-wied",
    name: "Tony Wied",
    slugs: ["tony-wied", "hon-tony-wied"],
    mode: "politicians",
    matchNames: ["Tony Wied"],
  },
  {
    id: "scott-franklin",
    name: "Scott Franklin",
    slugs: ["scott-franklin", "hon-scott-franklin", "hon-c-scott-franklin", "hon-scott-scott-franklin"],
    mode: "politicians",
    matchNames: ["Scott Franklin", "C. Scott Franklin"],
  },
  {
    id: "dave-mccormick",
    name: "Dave McCormick",
    slugs: ["dave-mccormick", "david-h-mccormick"],
    mode: "politicians",
    matchNames: ["Dave McCormick", "David McCormick", "David H McCormick"],
  },
  {
    id: "jeff-bezos",
    name: "Jeff Bezos",
    slugs: ["jeff-bezos", "bezos-jeffrey-p"],
    mode: "insiders",
    matchNames: ["BEZOS JEFFREY P", "Jeff Bezos", "Jeffrey Bezos"],
    ciks: ["1043298"],
  },
  {
    id: "sundar-pichai",
    name: "Sundar Pichai",
    slugs: ["sundar-pichai", "pichai-sundar"],
    mode: "insiders",
    matchNames: ["Pichai Sundar", "Sundar Pichai"],
    ciks: ["1534753"],
  },
  {
    id: "michael-dell",
    name: "Michael Dell",
    slugs: ["michael-dell", "dell-michael-s"],
    mode: "insiders",
    matchNames: ["DELL MICHAEL S", "Michael Dell"],
    ciks: ["908724"],
  },
  {
    id: "marc-benioff",
    name: "Marc Benioff",
    slugs: ["marc-benioff", "benioff-marc"],
    mode: "insiders",
    matchNames: ["Benioff Marc", "Marc Benioff"],
    ciks: ["1294693"],
  },
  {
    id: "michael-saylor",
    name: "Michael Saylor",
    slugs: ["michael-saylor", "saylor-michael-j"],
    mode: "insiders",
    matchNames: ["SAYLOR MICHAEL J", "Michael Saylor"],
    ciks: ["1079782"],
  },
  {
    id: "ryan-cohen",
    name: "Ryan Cohen",
    slugs: ["ryan-cohen", "cohen-ryan"],
    mode: "insiders",
    matchNames: ["Cohen Ryan", "Ryan Cohen"],
    ciks: ["1767470"],
  },
  {
    id: "brian-armstrong",
    name: "Brian Armstrong",
    slugs: ["brian-armstrong", "armstrong-brian"],
    mode: "insiders",
    matchNames: ["Armstrong Brian", "Brian Armstrong"],
    ciks: ["1851492"],
  },
  {
    id: "hock-tan",
    name: "Hock Tan",
    slugs: ["hock-tan", "tan-hock-e"],
    mode: "insiders",
    matchNames: ["TAN HOCK E", "Hock Tan"],
    ciks: ["1211588"],
  },
  {
    id: "situational-awareness",
    name: "Situational Awareness",
    slugs: ["situational-awareness", "situational-awareness-lp"],
    mode: "institutions",
    matchNames: ["Situational Awareness", "Situational Awareness LP"],
    ciks: ["2045724"],
  },
  {
    id: "tiger-global",
    name: "Tiger Global",
    slugs: ["tiger-global", "tiger-global-management", "tiger-global-management-llc"],
    mode: "institutions",
    matchNames: ["Tiger Global", "Tiger Global Management", "Tiger Global Management LLC"],
    ciks: ["1167483"],
  },
  {
    id: "third-point",
    name: "Third Point",
    slugs: ["third-point", "third-point-llc"],
    mode: "institutions",
    matchNames: ["Third Point", "Third Point LLC"],
    ciks: ["1040273"],
  },
  {
    id: "lone-pine",
    name: "Lone Pine",
    slugs: ["lone-pine", "lone-pine-capital", "lone-pine-capital-llc"],
    mode: "institutions",
    matchNames: ["Lone Pine", "Lone Pine Capital", "Lone Pine Capital LLC"],
    ciks: ["1061165"],
  },
  {
    id: "tci-fund",
    name: "TCI Fund",
    slugs: ["tci-fund", "tci-fund-management-ltd"],
    mode: "institutions",
    matchNames: ["TCI Fund", "TCI Fund Management", "TCI Fund Management Ltd"],
    ciks: ["1647251"],
  },
  {
    id: "himalaya-capital",
    name: "Himalaya Capital",
    slugs: ["himalaya-capital", "himalaya-capital-management-llc"],
    mode: "institutions",
    matchNames: ["Himalaya Capital", "Himalaya Capital Management", "Himalaya Capital Management LLC"],
    ciks: ["1709323"],
  },
  {
    id: "valueact",
    name: "ValueAct",
    slugs: ["valueact", "valueact-holdings-l-p"],
    mode: "institutions",
    matchNames: ["ValueAct", "ValueAct Capital", "ValueAct Holdings, L.P."],
    ciks: ["1418814"],
  },
  {
    id: "trian",
    name: "Trian",
    slugs: ["trian", "trian-fund-management-l-p"],
    mode: "institutions",
    matchNames: ["Trian", "Trian Partners", "Trian Fund Management, L.P."],
    ciks: ["1345471"],
  },
  {
    id: "starboard-value",
    name: "Starboard Value",
    slugs: ["starboard-value", "starboard-value-lp"],
    mode: "institutions",
    matchNames: ["Starboard Value", "Starboard Value LP"],
    ciks: ["1517137"],
  },
  {
    id: "pabrai",
    name: "Pabrai Investments",
    slugs: ["pabrai", "pabrai-investments", "dalal-street-llc"],
    mode: "institutions",
    matchNames: ["Pabrai Investments", "Dalal Street", "Dalal Street, LLC"],
    ciks: ["1549575"],
  },
  {
    id: "akre-capital",
    name: "Akre Capital",
    slugs: ["akre-capital", "akre-capital-management-llc"],
    mode: "institutions",
    matchNames: ["Akre Capital", "Akre Capital Management", "Akre Capital Management LLC"],
    ciks: ["1112520"],
  },
  {
    id: "fundsmith",
    name: "Fundsmith",
    slugs: ["fundsmith", "fundsmith-llp"],
    mode: "institutions",
    matchNames: ["Fundsmith", "Fundsmith LLP"],
    ciks: ["1569205"],
  },
  {
    id: "hh-international",
    name: "H&H International",
    slugs: ["hh-international", "h-h-international", "h-h-international-investment-llc"],
    mode: "institutions",
    matchNames: ["H&H International", "H&H International Investment", "H&H International Investment, LLC"],
    ciks: ["1759760"],
  },
  {
    id: "gates-foundation",
    name: "Gates Foundation",
    slugs: ["gates-foundation", "gates-foundation-trust"],
    mode: "institutions",
    matchNames: ["Gates Foundation", "Gates Foundation Trust", "Bill & Melinda Gates Foundation Trust"],
    ciks: ["1166559"],
  },
  {
    id: "nvidia",
    name: "Nvidia",
    slugs: ["nvidia", "nvidia-corp"],
    mode: "institutions",
    matchNames: ["Nvidia", "NVIDIA Corp"],
    ciks: ["1045810"],
  },
];

export function allWatchlistSlugs(): string[] {
  return [...new Set(EXPLORE_WATCHLIST_CATALOG.flatMap((e) => e.slugs.map((s) => s.toLowerCase())))];
}

export function normalizeTrackedName(raw: string | null | undefined): string {
  return String(raw ?? "")
    .toLowerCase()
    .replace(/^(the\s+)?(honorable|hon\.?|mr\.?|mrs\.?|ms\.?)\s+/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

const TITLES = new Set(["the", "honorable", "hon", "mr", "mrs", "ms", "dr", "jr", "sr", "ii", "iii", "iv"]);
const nameWords = (raw: string | null | undefined) =>
  String(raw ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !TITLES.has(w));

/**
 * The tracked politician with this name, or null. Congress has no filer ids, so every word of a known name must be there
 * in full: "Peters, Hon. Scott H." is Scott Peters, "Austin Scott" is not Rick Scott.
 */
export function trackedPolitician(name: string | null | undefined): ExploreWatchlistCatalogEntry | null {
  const words = new Set(nameWords(name));
  if (words.size < 2) return null;
  return (
    EXPLORE_WATCHLIST_CATALOG.find(
      (e) =>
        e.mode === "politicians" &&
        [e.name, ...e.matchNames].some((n) => {
          const wanted = nameWords(n).filter((w) => w.length > 1);
          return wanted.length >= 2 && wanted.every((w) => words.has(w));
        }),
    ) ?? null
  );
}

const BY_CIK = new Map(EXPLORE_WATCHLIST_CATALOG.flatMap((e) => (e.ciks ?? []).map((cik) => [cik, e] as const)));

/** The tracked insider or fund with this SEC id, or null. A namesake has a different id. */
export function trackedByCik(cik: string | null | undefined): ExploreWatchlistCatalogEntry | null {
  return BY_CIK.get(String(cik ?? "").replace(/\D/g, "").replace(/^0+/, "")) ?? null;
}

const bareSlug = (slug: string) => slug.replace(/-(institution|insider|politician)-[a-f0-9]+$/, "");
const SLUG_TO_ID = new Map(EXPLORE_WATCHLIST_CATALOG.flatMap((e) => [e.id, ...e.slugs].map((s) => [s.toLowerCase(), e.id] as const)));
const NAME_TO_ID = new Map(EXPLORE_WATCHLIST_CATALOG.flatMap((e) => [e.name, ...e.matchNames].map((n) => [normalizeTrackedName(n), e.id] as const)));

/** Map a stored filer onto the catalog id the website uses. Returns the slug itself when nobody we track matches. */
export function catalogIdForFiler(slug: string | null | undefined, name?: string | null): string | null {
  const s = String(slug ?? "").trim().toLowerCase();
  return (
    SLUG_TO_ID.get(s) ??
    SLUG_TO_ID.get(bareSlug(s)) ??
    NAME_TO_ID.get(normalizeTrackedName(name)) ??
    trackedPolitician(name)?.id ??
    (s || null)
  );
}
