import assert from "node:assert/strict";
import { test } from "node:test";
import { EXPLORE_WATCHLIST_CATALOG as CATALOG, catalogIdForFiler, trackedByCik, trackedPolitician } from "./watchlist-catalog.js";
// @ts-ignore the website's copy of the list is plain JavaScript
import { EXPLORE_WATCHLIST_CATALOG as WEBSITE } from "../../../frontend/src/exploreWatchlistCatalog.js";

test("the server and the website track the same investors under the same addresses", () => {
  const key = (id: string, mode: string, slugs: string[]) => `${id} ${mode} ${[...new Set([id, ...slugs])].sort().join(",")}`;
  assert.deepEqual(CATALOG.map((e) => key(e.id, e.mode, e.slugs)).sort(), WEBSITE.map((p: any) => key(p.slug, p.mode, p.slugAliases)).sort());
});

test("every insider and fund has an official id, and no id or address is shared", () => {
  for (const e of CATALOG) assert.equal(Boolean(e.ciks?.length), e.mode !== "politicians", e.id);
  for (const all of [CATALOG.flatMap((e) => e.ciks ?? []), CATALOG.flatMap((e) => [...new Set([e.id, ...e.slugs])])]) assert.equal(new Set(all).size, all.length);
});

test("insiders and funds are told apart by id", () => {
  assert.equal(trackedByCik("0001214156")?.id, "tim-cook");
  for (const other of ["0001999999", "", null]) assert.equal(trackedByCik(other), null);
  // All of these are in the database today.
  for (const [slug, name] of [["cook-timothy-patrick-insider-0f2a18", "Cook Timothy Patrick"], ["bridgewater-timothy-a", "BRIDGEWATER TIMOTHY A"], ["citadel-advisors-llc", "CITADEL ADVISORS LLC"]]) assert.equal(catalogIdForFiler(slug, name), slug);
});

test("politicians are recognised in every way the reports write them, and namesakes are not", () => {
  const who = (name: string) => trackedPolitician(name)?.id ?? null;
  const known: [string, string][] = [
    ["Pelosi, Hon.. Nancy", "nancy-pelosi"], ["Greene, Hon.. Marjorie Taylor Mrs", "marjorie-taylor-greene"], ["Franklin, Hon.. Scott Scott", "scott-franklin"],
    ["Beyer, Hon.. Donald Sternoff Jr.", "don-beyer"], ["McClain Delaney, Hon.. April", "april-mcclain-delaney"], ["McClain, Hon.. Lisa", "lisa-mcclain"],
    ["Peters, Hon.. Scott H.", "scott-peters"], ["Wied, Tony", "tony-wied"], ["Trump, Donald J", "donald-trump"], ["David H Mccormick", "dave-mccormick"], ["Thomas H Tuberville", "tommy-tuberville"],
  ];
  for (const [name, id] of known) assert.equal(who(name), id, name);
  for (const name of ["Gary C Peters", "Trump, Ivanka", "Scott, Hon.. Austin", "Goldman, Hon.. Craig", "Rick Scott", "Franklin", "", "Delaney, Hon.. John"]) assert.equal(who(name), null, name);
});

test("people already in the database stay on their pages", () => {
  const stored: [string, string, string][] = [
    ["hon-marjorie-taylor-mrs-greene", "Hon. Marjorie Taylor Mrs Greene", "marjorie-taylor-greene"], ["mr-thomas-h-tuberville-politician-7dd121", "Mr. Thomas H Tuberville", "tommy-tuberville"],
    ["pershing-square-holdco-l-p", "PERSHING SQUARE HOLDCO, L.P.", "pershing-square"], ["berkshire-hathaway-inc-insider-8877f1", "BERKSHIRE HATHAWAY INC", "berkshire-hathaway"],
    ["tiger-global-management-llc-institution-2ef6ec", "TIGER GLOBAL MANAGEMENT LLC", "tiger-global"], ["icahn-carl-c", "ICAHN CARL C", "icahn-capital"], ["tan-hock-e", "TAN HOCK E", "hock-tan"],
    ["elliott-management-corp", "ELLIOTT MANAGEMENT CORP", "elliott-management"], ["hon-daniel-goldman", "Hon. Daniel Goldman", "daniel-goldman"], ["donald-j-trump", "Donald J Trump", "donald-trump"],
  ];
  for (const [slug, name, id] of stored) assert.equal(catalogIdForFiler(slug, name), id, slug);
});
