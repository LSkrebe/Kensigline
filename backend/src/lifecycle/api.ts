import type http from "node:http";
import { bearerToken, verifyAccessToken } from "../core/auth-session.js";
import { findUserById } from "../core/auth-users.js";
import { json, sendJson } from "../core/http.js";
import { clientIp, createRateLimiter } from "../core/rate-limit.js";
import { frontendOrigin } from "../alerts/config.js";
import {
  cleanInvestorIds,
  confirmSubscriber,
  followAlertsOn,
  followsFromSubscription,
  listFollows,
  replaceFollows,
  replaceStockFollows,
  saveHeardFrom,
  setFollowAlerts,
  subscribe,
} from "./subscribers.js";
import { cachedPublic } from "../public/cache.js";
import { groupFeed, onList } from "../public/feed.js";
import { cleanTickers, listFilings } from "../public/filings.js";
import { forPage } from "../public/format.js";
import { unsubscribeWithToken } from "./sends.js";

const overSubscribeLimit = createRateLimiter(10, 15 * 60 * 1000);

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const body = await json(req);
  return body && typeof body === "object" ? body : {};
}

export async function handleSubscribe(req: http.IncomingMessage, res: http.ServerResponse) {
  if (overSubscribeLimit(clientIp(req))) {
    sendJson(res, 429, { ok: false, error: "rate_limited", message: "Too many tries. Wait a few minutes." });
    return;
  }
  const body = await readBody(req);
  // Hidden from people, filled in by simple bots.
  if (String(body.website ?? "").trim()) {
    sendJson(res, 200, { ok: true });
    return;
  }
  try {
    const valid = await subscribe({
      email: body.email,
      investors: body.investors,
      tickers: body.tickers,
      source: body.source,
      ref: body.ref,
      visitorId: body.visitor_id,
    });
    if (!valid) sendJson(res, 400, { ok: false, error: "invalid_email", message: "Enter a valid email." });
    else sendJson(res, 200, { ok: true });
  } catch (err) {
    console.warn("[subscribe] failed", err instanceof Error ? err.message : err);
    sendJson(res, 503, { ok: false, error: "try_again", message: "We could not send the email. Try again in a minute." });
  }
}

export async function handleConfirmEmail(req: http.IncomingMessage, res: http.ServerResponse) {
  const result = await confirmSubscriber((await readBody(req)).token);
  if (!result) sendJson(res, 400, { ok: false, error: "link_expired", message: "This link has expired. Sign up again." });
  else sendJson(res, 200, { ok: true, investors: result.investors });
}

/**
 * POST works from the page and from the one-click button mail apps show (the token is in the query).
 * GET only opens the page, because mail scanners follow every link and would unsubscribe people.
 */
export async function handleUnsubscribe(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const fromQuery = url.searchParams.get("t");
  if (req.method === "GET") {
    res.writeHead(302, { location: `${frontendOrigin()}/unsubscribe#t=${encodeURIComponent(fromQuery ?? "")}` });
    res.end();
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { ok: false, error: "method_not_allowed" });
    return;
  }
  const token = fromQuery ?? (await readBody(req)).token;
  if (await unsubscribeWithToken(token)) sendJson(res, 200, { ok: true });
  else sendJson(res, 400, { ok: false, error: "invalid_link", message: "This unsubscribe link is not valid." });
}

/** Works for any signed-in account, so people can choose what to follow before they pay. */
export async function handleFollows(req: http.IncomingMessage, res: http.ServerResponse) {
  const user = await verifyAccessToken(bearerToken(req) ?? "");
  if (!user) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }
  if (req.method === "GET") {
    const { investors, tickers } = await listFollows(user.sub);
    // Only for a proven mailbox, or anyone could read another subscriber's picks by signing up as them.
    const account = investors.length && tickers.length ? null : await findUserById(user.sub);
    const saved = account?.email_verified_at ? await followsFromSubscription(account.email) : null;
    sendJson(res, 200, {
      ok: true,
      investors,
      tickers,
      suggested: investors.length ? [] : (saved?.investors ?? []),
      suggested_tickers: tickers.length ? [] : (saved?.tickers ?? []),
      alerts: await followAlertsOn(user.sub),
    });
    return;
  }
  if (req.method === "PUT") {
    const body = await readBody(req);
    if (Array.isArray(body.investors)) await replaceFollows(user.sub, cleanInvestorIds(body.investors));
    if (Array.isArray(body.tickers)) await replaceStockFollows(user.sub, cleanTickers(body.tickers));
    if (typeof body.alerts === "boolean" && user.email) await setFollowAlerts(user.sub, user.email, body.alerts);
    if (body.heard_from) await saveHeardFrom(user.sub, body.heard_from);
    sendJson(res, 200, { ok: true, ...(await listFollows(user.sub)), alerts: await followAlertsOn(user.sub) });
    return;
  }
  sendJson(res, 405, { ok: false, error: "method_not_allowed" });
}

const FEED_DAYS = 120;

/** Members only: the billing gate runs before this. Nothing here waits for the free pages' delay. */
export async function handleMemberFeed(req: http.IncomingMessage, res: http.ServerResponse, url: URL) {
  const user = await verifyAccessToken(bearerToken(req) ?? "");
  if (!user) {
    sendJson(res, 401, { ok: false, error: "unauthorized" });
    return;
  }
  if (url.searchParams.has("ticker")) {
    const [ticker] = cleanTickers(url.searchParams.get("ticker"));
    if (!ticker) {
      sendJson(res, 400, { ok: false, error: "ticker_required" });
      return;
    }
    const trades = await cachedPublic(`member-feed:${ticker}`, async () =>
      (await listFilings({ tickers: [ticker], limit: 500, delayHours: 0 })).map(forPage),
    );
    sendJson(res, 200, { ok: true, everyone: groupFeed(trades, 60) });
    return;
  }
  const [trades, follows] = await Promise.all([
    cachedPublic("member-feed", async () =>
      (await listFilings({ limit: 3_000, filedWithinDays: FEED_DAYS, delayHours: 0 })).map(forPage),
    ),
    listFollows(user.sub),
  ]);
  sendJson(res, 200, {
    ok: true,
    days: FEED_DAYS,
    following: { investors: follows.investors.length, stocks: follows.tickers.length },
    mine: groupFeed(onList(trades, follows), 20, follows.tickers),
    everyone: groupFeed(trades, 20),
  });
}
