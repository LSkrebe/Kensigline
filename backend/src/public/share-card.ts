/**
 * 1200x630 preview image for a stock, an investor or a filing day, used when a link is shared.
 * It only draws our own data. Text from the URL is never printed, so nobody can forge a branded card.
 */
import { createRequire } from "node:module";
import type http from "node:http";
import path from "node:path";
import { frontendOrigin } from "../alerts/config.js";
import { investorPage, stockPage } from "./api.js";
import { cachedPublic } from "./cache.js";
import { cleanTicker, publicInvestor } from "./filings.js";
import { ACTION_WORDS, filingAmount, filingDates, longDate, type FilingText } from "./format.js";
import { scoreboardPage } from "./insights.js";
import { buildPublicResearchEvent } from "./research.js";

const W = 1200;
const H = 630;
const FONT = "MercerlineCard";
let fontsReady = false;

async function canvasLib() {
  const lib = await import("@napi-rs/canvas");
  if (!fontsReady) {
    // Ships with pdfjs-dist, so the card looks the same on servers with no fonts installed.
    const dir = path.join(path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")), "standard_fonts");
    lib.GlobalFonts.registerFromPath(path.join(dir, "LiberationSans-Regular.ttf"), FONT);
    lib.GlobalFonts.registerFromPath(path.join(dir, "LiberationSans-Bold.ttf"), FONT);
    fontsReady = true;
  }
  return lib;
}

type Card = { kicker: string; title: string; detail: string; note: string; portrait: string | null };

function filingCard(kicker: string, f: FilingText, more: number): Card {
  return {
    kicker,
    title: `${f.investor.name} ${ACTION_WORDS[f.action]} ${f.option ? "options on " : ""}${f.company}`,
    detail: [f.ticker, filingAmount(f)].filter(Boolean).join("  ·  "),
    note: `${filingDates(f)}${more > 0 ? `  ·  ${more} more on Mercerline` : ""}`,
    portrait: f.investor.id,
  };
}

const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n * 100).toFixed(1)}%`;

function scoreboardCard(board: NonNullable<Awaited<ReturnType<typeof scoreboardPage>>>): Card {
  return {
    kicker: "ONE-YEAR SCOREBOARD",
    title: `${board.traded.beat} of ${board.traded.people} famous investors beat the S&P 500`,
    detail: `Their average ${signed(board.traded.average)}  ·  S&P 500, same days ${signed(board.traded.index)}`,
    note: `Year to ${longDate(board.end)}, from public filings`,
    portrait: null,
  };
}

export async function cardFor(params: URLSearchParams): Promise<Card | null> {
  if (params.has("board")) {
    const board = await cachedPublic("scoreboard", scoreboardPage);
    return board && scoreboardCard(board);
  }
  const investor = publicInvestor(params.get("investor"));
  if (investor) {
    const page = await cachedPublic(`investor:${investor.id}`, () => investorPage(investor.id));
    const top = page?.recent[0];
    if (page && top) return filingCard("LATEST DISCLOSED TRADE", top, Math.max(0, page.lastYear.trades - 1));
    return { kicker: "TRACKED INVESTOR", title: investor.name, detail: "Stock disclosures", note: "Every public filing in one place", portrait: investor.id };
  }
  const ticker = cleanTicker(params.get("ticker"));
  if (ticker) {
    const page = await cachedPublic(`stock:${ticker}`, () => stockPage(ticker));
    return page ? filingCard(`${ticker} DISCLOSURES`, page.recent[0]!, page.totals.trades - 1) : null;
  }
  const day = await buildPublicResearchEvent(String(params.get("day") ?? ""));
  return day.ok ? filingCard("DISCLOSED", day.filings[0]!, day.total - 1) : null;
}

function wrap(measure: (s: string) => number, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next) <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1]!;
  while (last && measure(`${last}…`) > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.trimEnd()}…`;
  return kept;
}

async function loadPortrait(id: string): Promise<Buffer | null> {
  try {
    const res = await fetch(`${frontendOrigin()}/investors/${id}.webp`, { signal: AbortSignal.timeout(2_500) });
    if (!res.ok || !String(res.headers.get("content-type")).startsWith("image/")) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

export async function renderCard(card: Card): Promise<Buffer> {
  const { createCanvas, loadImage } = await canvasLib();
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#080809";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";

  const photo = card.portrait ? await loadPortrait(card.portrait) : null;
  let textWidth = W - 144;
  if (photo) {
    try {
      const img = await loadImage(photo);
      const size = 300;
      const x = W - 72 - size;
      const scale = Math.max(size / img.width, size / img.height);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, 150, size, size, 28);
      ctx.clip();
      ctx.drawImage(img, x + (size - img.width * scale) / 2, 150, img.width * scale, img.height * scale);
      ctx.restore();
      textWidth -= size + 48;
    } catch {
      /* an unreadable portrait just leaves more room for text */
    }
  }

  const text = (value: string, y: number, size: number, color: string, weight = "normal") => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.fillText(value, 72, y);
  };
  text("MERCERLINE", 96, 26, "#ffffff", "bold");
  text(card.kicker, 172, 24, "#a8c4ff", "bold");
  ctx.font = `bold 62px ${FONT}`;
  const lines = wrap((s) => ctx.measureText(s).width, card.title, textWidth, 4);
  lines.forEach((line, i) => text(line, 250 + i * 72, 62, "#ffffff", "bold"));
  text(card.detail, 262 + lines.length * 72, 36, "#c8d0da");
  text(card.note, H - 60, 24, "#8d949e");
  return canvas.toBuffer("image/png");
}

export async function handleShareCard(res: http.ServerResponse, url: URL): Promise<void> {
  const card = await cardFor(url.searchParams).catch((err) => {
    console.warn("[share-card] data_failed", err instanceof Error ? err.message : err);
    return null;
  });
  if (!card) {
    res.writeHead(302, { location: `${frontendOrigin()}/og-image.png`, "cache-control": "public, max-age=300" });
    res.end();
    return;
  }
  const png = await cachedPublic(`card:${JSON.stringify(card)}`, () => renderCard(card));
  res.writeHead(200, { "content-type": "image/png", "cache-control": "public, max-age=3600" });
  res.end(png);
}
