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
import { cleanTickers } from "../public/filings.js";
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
