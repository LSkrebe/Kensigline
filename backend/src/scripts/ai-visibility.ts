/**
 * Asks ChatGPT's model the questions buyers ask, with web search on, and records what it searched for, which
 * sites it used and whether it named Mercerline or a competitor. Run it before and after a change to compare.
 *
 *   npm run ai:check --prefix backend              every question, three times
 *   npm run ai:check --prefix backend -- --limit 5 --runs 1
 *
 * Needs OPENAI_API_KEY. OpenAI bills each web search and the text it reads, so start with a small --limit.
 * API answers can differ from the ChatGPT app, so check the important ones there too.
 */
import "../load-env.js";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const US = /mercerline/i;
const RIVALS: Record<string, RegExp> = {
  "Quiver Quantitative": /quiver/i,
  "Unusual Whales": /unusual ?whales/i,
  "Capitol Trades": /capitol ?trades/i,
  OpenInsider: /open ?insider/i,
  WhaleWisdom: /whale ?wisdom/i,
  Dataroma: /dataroma/i,
  Autopilot: /\bautopilot\b/i,
  InsiderFinance: /insider ?finance/i,
};

export type Answer = { text: string; searches: string[]; cited: string[]; consulted: string[] };

/** Reads one Responses API result. Fields can be missing, so every step has a fallback. */
export function readAnswer(response: any): Answer {
  const output: any[] = Array.isArray(response?.output) ? response.output : [];
  const calls = output.filter((item) => item?.type === "web_search_call");
  const parts = output.filter((item) => item?.type === "message").flatMap((item) => item.content ?? []);
  const urls = (list: any[]) => [...new Set(list.map((x) => x?.url).filter((u): u is string => typeof u === "string"))];
  return {
    text: parts.map((p: any) => p?.text ?? "").join("\n"),
    searches: calls.flatMap((c) => c.action?.queries ?? []),
    cited: urls(parts.flatMap((p: any) => p?.annotations ?? []).filter((a: any) => a?.type === "url_citation")),
    consulted: urls(calls.flatMap((c) => c.action?.sources ?? [])),
  };
}

export function parseQuestions(file: string): { topic: string; question: string }[] {
  return file.split("\n").flatMap((line) => {
    const [topic, question] = line.split("|").map((part) => part.trim());
    return topic && question && !topic.startsWith("#") ? [{ topic, question }] : [];
  });
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
/** Quoted, and never starting with a character that spreadsheets treat as a formula. */
const cell = (value: unknown) => `"${String(value ?? "").replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
const top = (values: string[], n: number) => {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, n);
};

async function ask(question: string): Promise<Answer> {
  const res = await fetch(`${process.env.AI_CHECK_API_BASE || "https://api.openai.com/v1"}/responses`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: process.env.AI_CHECK_MODEL || "gpt-6.3-astra",
      input: question,
      tools: [{ type: "web_search", user_location: { type: "approximate", country: process.env.AI_CHECK_COUNTRY || "US" } }],
      include: ["web_search_call.action.sources"],
      store: false,
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${data?.error?.message ?? "no details"}`);
  return readAnswer(data);
}

async function main() {
  const flag = (name: string, fallback: number) => {
    const at = process.argv.indexOf(`--${name}`);
    const n = at > 0 ? Number(process.argv[at + 1]) : fallback;
    return Number.isInteger(n) && n > 0 ? n : fallback;
  };
  if (!process.env.OPENAI_API_KEY) throw new Error("Set OPENAI_API_KEY first.");
  const all = parseQuestions(await readFile(path.join(ROOT, "marketing/ai-questions.txt"), "utf8"));
  const questions = all.slice(0, flag("limit", all.length));
  const runs = flag("runs", 3);
  console.log(`Asking ${questions.length} questions ${runs} time(s) each.`);

  const rows: (Answer & { topic: string; question: string; run: number })[] = [];
  let failed = 0;
  for (const { topic, question } of questions) {
    for (let run = 1; run <= runs; run++) {
      try {
        rows.push({ topic, question, run, ...(await ask(question)) });
        process.stdout.write(".");
      } catch (err) {
        failed++;
        console.error(`\n${question}: ${err instanceof Error ? err.message : err}`);
        // A bad key or empty balance fails every time. Stop before repeating it.
        if (!rows.length && failed >= 3) throw new Error("Stopped after three failures and no answers.");
      }
    }
  }
  if (!rows.length) throw new Error("No answers.");

  const dir = path.join(ROOT, "marketing/ai-checks");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${new Date().toISOString().slice(0, 16).replace(":", "")}.csv`);
  const head = ["topic", "question", "run", "names Mercerline", "cites Mercerline", "rivals named", "searches", "cited pages"];
  await writeFile(
    file,
    [
      head,
      ...rows.map((r) => [
        r.topic,
        r.question,
        r.run,
        US.test(r.text) ? "yes" : "no",
        r.cited.some((u) => US.test(host(u))) ? "yes" : "no",
        Object.keys(RIVALS).filter((name) => RIVALS[name]!.test(r.text)).join("; "),
        r.searches.join("; "),
        r.cited.join(" "),
      ]),
    ]
      .map((line) => line.map(cell).join(","))
      .join("\n") + "\n",
  );

  const share = (n: number) => `${n} of ${rows.length} answers`;
  console.log(`\n\nNames Mercerline: ${share(rows.filter((r) => US.test(r.text)).length)}`);
  console.log(`Cites Mercerline: ${share(rows.filter((r) => r.cited.some((u) => US.test(host(u)))).length)}`);
  for (const [name, pattern] of Object.entries(RIVALS)) {
    const n = rows.filter((r) => pattern.test(r.text)).length;
    if (n) console.log(`${name}: ${share(n)}`);
  }
  console.log("\nSites it cites most. These are the ones worth being listed on:");
  for (const [site, n] of top(rows.flatMap((r) => [...new Set(r.cited.map(host))]), 15)) console.log(`  ${n}  ${site}`);
  console.log("\nSearches it repeats most. Check that a page of ours answers each one:");
  for (const [search, n] of top(rows.flatMap((r) => r.searches.map((q) => q.toLowerCase())), 20)) console.log(`  ${n}  ${search}`);
  console.log(`\n${failed ? `${failed} failed. ` : ""}Saved ${path.relative(ROOT, file)}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
