/**
 * Runs the real API against a throwaway Postgres, with local stand-ins for Whop and Resend.
 * Only used when TEST_DATABASE_URL is set, and only ever talks to 127.0.0.1.
 */
import http from "node:http";
import type { AddressInfo } from "node:net";

export type SentEmail = { to: string[]; subject: string; html: string; text: string; headers?: Record<string, string> };

export function testDatabaseUrl(): string | null {
  const url = String(process.env.TEST_DATABASE_URL ?? "").trim();
  if (!url) return null;
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") throw new Error("TEST_DATABASE_URL must be a local database");
  return url;
}

async function listen(handler: http.RequestListener): Promise<{ url: string; close: () => void }> {
  const server = http.createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, close: () => server.close() };
}

async function body(req: http.IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : null;
}

export async function startStubs() {
  const emails: SentEmail[] = [];
  const checkouts: any[] = [];
  const payments = new Map<string, any>();
  const memberships = new Map<string, any>();
  const members: any[] = [];
  const control = { emailStatus: 200, whopStatus: 200 };
  const reply = (res: http.ServerResponse, status: number, data: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(data));
  };
  const resend = await listen(async (req, res) => {
    const data = await body(req);
    if (control.emailStatus !== 200) return reply(res, control.emailStatus, { message: "stub_failure" });
    emails.push({ ...data, to: [data.to].flat() });
    reply(res, 200, { id: `email_${emails.length}` });
  });
  const whop = await listen(async (req, res) => {
    const path = new URL(req.url ?? "/", "http://stub").pathname;
    if (req.method === "POST" && path.includes("checkout_configurations")) {
      const data = await body(req);
      checkouts.push(data);
      const id = `ch_${checkouts.length}`;
      return reply(res, 200, { id, purchase_url: `https://whop.com/checkout/${id}/`, ...data });
    }
    const id = path.split("/").pop()!;
    if (id === "payments") {
      if (control.whopStatus !== 200) return reply(res, control.whopStatus, { error: { message: "stub_failure" } });
      return reply(res, 200, { data: [...payments.values()], page_info: { has_next_page: false, end_cursor: null } });
    }
    if (id === "members") return reply(res, 200, { data: members, page_info: { has_next_page: false } });
    if (path.includes("checkout_configurations")) return reply(res, 200, { id, ...checkouts[Number(id.slice(3)) - 1] });
    const found = path.includes("/payments/") ? payments.get(id) : memberships.get(id);
    reply(res, found ? 200 : 404, found ?? { error: { message: "not found" } });
  });
  return {
    emails,
    checkouts,
    payments,
    memberships,
    members,
    control,
    resendUrl: resend.url,
    whopUrl: whop.url,
    close: () => {
      resend.close();
      whop.close();
    },
  };
}

export function useTestEnvironment(databaseUrl: string, stubs: { resendUrl: string; whopUrl: string }) {
  Object.assign(process.env, {
    DATABASE_URL: databaseUrl,
    DATABASE_WORKER_URL: databaseUrl,
    AUTH_SECRET: "test-secret-test-secret-test-secret-00",
    RESEND_API_KEY: "test",
    RESEND_API_BASE: stubs.resendUrl,
    WHOP_API_KEY: "test",
    WHOP_API_BASE: stubs.whopUrl,
    WHOP_COMPANY_ID: "biz_test",
    WHOP_WEBHOOK_SECRET: "test",
    WHOP_PLAN_ID_MEMBER_MONTHLY: "plan_month",
    WHOP_PLAN_ID_MEMBER_YEARLY: "plan_year",
    WHOP_PLAN_ID_MEMBER_MONTHLY_TRIAL: "plan_month_trial",
    WHOP_PLAN_ID_YEARLY: "plan_old_year",
    FRONTEND_URL: "https://mercerline.test",
    MAIL_POSTAL_ADDRESS: "1 Test Street, Vilnius",
    LIFECYCLE_EMAILS_ENABLED: "1",
    WAITLIST_MODE: "0",
    WORKERS_ENABLED: "0",
    SEC_USER_AGENT: "local tests",
    SEC_MIN_INTERVAL_MS: "0",
    BILLING_ACCESS_CACHE_TTL_MS: "5000",
  });
}

const SEC_TITLES = { 0: { cik_str: 1045810, ticker: "NVDA", title: "NVIDIA CORP" }, 1: { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
  2: { cik_str: 1652044, ticker: "GOOGL", title: "Alphabet Inc." }, 3: { cik_str: 1327567, ticker: "PANW", title: "Palo Alto Networks Inc" }, 4: { cik_str: 884394, ticker: "SPY", title: "STATE STREET SPDR S&P 500 ETF TRUST" },
  5: { cik_str: 1318605, ticker: "TSLA", title: "Tesla, Inc." }, 6: { cik_str: 789019, ticker: "MSFT", title: "MICROSOFT CORP" }, 7: { cik_str: 1326801, ticker: "META", title: "Meta Platforms, Inc." } };

/** Tests never reach the internet: only the local stubs and a short copy of the SEC ticker list answer. */
export function blockInternet() {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : (input.url ?? input.href));
    if (url.hostname === "127.0.0.1") return realFetch(input, init);
    if (url.pathname.endsWith("company_tickers.json")) return Response.json(SEC_TITLES);
    throw new Error(`blocked in tests: ${url.hostname}`);
  }) as typeof fetch;
}

/** Calls a route handler over real HTTP. */
export async function serve(routes: Record<string, (req: http.IncomingMessage, res: http.ServerResponse, url: URL) => unknown>) {
  let ip = 0;
  const server = await listen(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://test");
    const handler = routes[`${req.method} ${url.pathname}`];
    try {
      if (!handler) throw new Error(`no route ${req.method} ${url.pathname}`);
      await handler(req, res, url);
    } catch (err) {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: String(err) }));
    }
  });
  return {
    close: server.close,
    async call(method: string, path: string, data?: unknown, token?: string) {
      const res = await fetch(server.url + path, {
        method,
        redirect: "manual",
        headers: {
          "content-type": "application/json",
          "cf-connecting-ip": `10.0.0.${(ip = (ip + 1) % 250)}`,
          ...(token ? { authorization: `Bearer ${token}` } : {}),
        },
        ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      });
      const text = await res.text();
      let parsed: any = null;
      try {
        parsed = JSON.parse(text);
      } catch {
        /* not JSON */
      }
      return { status: res.status, data: parsed, text, headers: res.headers };
    },
  };
}

export function linkToken(email: SentEmail | undefined): string {
  const token = email?.text.match(/#t=([A-Za-z0-9_.-]+)/)?.[1];
  if (!token) throw new Error("no link in email");
  return token;
}

export async function until(check: () => boolean, label: string) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 30));
  }
  throw new Error(`timed out waiting for ${label}`);
}
