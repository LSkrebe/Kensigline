/**
 * Tells Bing and other IndexNow search engines which pages changed, so new filings are found within hours.
 * ChatGPT search uses outside search engines, Bing among them. Google does not take part and reads the sitemap.
 */
import { frontendOrigin } from "../alerts/config.js";
import { listFilings, publicDelayHours } from "./filings.js";

/** Public by design: the same value is served at /<key>.txt to prove the site is ours. */
export const INDEX_NOW_KEY = "ac6728051c51189a270619c1e990675f";
const HOUR = 3_600_000;

/** Pages whose content changed because a filing became public in the last `hours`. */
export async function changedPages(hours = 25, now = Date.now()): Promise<string[]> {
  const opened = now - (publicDelayHours() + hours) * HOUR;
  const fresh = (await listFilings({ limit: 3_000, filedWithinDays: 10 })).filter((f) => Date.parse(f.storedAt) >= opened);
  if (!fresh.length) return [];
  return [
    ...new Set([
      "/",
      "/research",
      "/scoreboard",
      "/overlap",
      ...fresh.flatMap((f) => [`/investor/${f.investor.id}`, `/stock/${f.ticker}`, `/research/${f.filedOn}`]),
    ]),
  ].slice(0, 10_000);
}

export async function pingIndexNow(): Promise<{ stopped?: string; pages?: number; status?: number }> {
  if (process.env.INDEXNOW_ENABLED !== "1") return { stopped: "indexnow_disabled" };
  const origin = frontendOrigin();
  const pages = await changedPages();
  if (!pages.length) return { stopped: "nothing_changed" };
  const res = await fetch(`${process.env.INDEXNOW_API_BASE || "https://api.indexnow.org"}/indexnow`, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(origin).host,
      key: INDEX_NOW_KEY,
      keyLocation: `${origin}/${INDEX_NOW_KEY}.txt`,
      urlList: pages.map((path) => origin + path),
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`indexnow_${res.status}`);
  return { pages: pages.length, status: res.status };
}
