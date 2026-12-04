import type http from "node:http";
import { json, sendJson } from "./http.js";
import { signInWithPassword, signUpWithPassword } from "./auth-users.js";

const hits = new Map<string, { n: number; reset: number }>();

function clientIp(req: http.IncomingMessage): string {
  const fwd = req.headers["x-forwarded-for"];
  const raw = Array.isArray(fwd) ? fwd[0] : fwd;
  const ip = String(raw ?? req.socket.remoteAddress ?? "").split(",")[0]?.trim();
  return ip || "unknown";
}

function limited(req: http.IncomingMessage): boolean {
  const now = Date.now();
  const ip = clientIp(req);
  const row = hits.get(ip);
  if (!row || row.reset < now) {
    hits.set(ip, { n: 1, reset: now + 15 * 60 * 1000 });
    return false;
  }
  row.n += 1;
  return row.n > 40;
}

async function handle(req: http.IncomingMessage, res: http.ServerResponse, kind: "signup" | "login") {
  if (limited(req)) {
    sendJson(res, 429, { ok: false, error: "rate_limited", message: "Too many attempts. Wait a few minutes and try again." });
    return;
  }
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await json(req)) ?? {};
  } catch {
    sendJson(res, 400, { ok: false, error: "invalid_json", message: "Could not read that request." });
    return;
  }
  const result =
    kind === "signup"
      ? await signUpWithPassword(body.email, body.password)
      : await signInWithPassword(body.email, body.password);
  if (!result.ok) {
    sendJson(res, result.status, { ok: false, error: result.error, message: result.message });
    return;
  }
  sendJson(res, 200, { ok: true, access_token: result.session.access_token, user: result.session.user });
}

export function handleAuthSignup(req: http.IncomingMessage, res: http.ServerResponse) {
  return handle(req, res, "signup");
}

export function handleAuthLogin(req: http.IncomingMessage, res: http.ServerResponse) {
  return handle(req, res, "login");
}
