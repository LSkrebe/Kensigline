import type http from "node:http";
import { json, sendJson } from "./http.js";
import { clientIp, createRateLimiter } from "./rate-limit.js";
import { authConfigured, bearerToken, normalizeEmail, passwordError, verifyAccessToken } from "./auth-session.js";
import {
  findUserById,
  sessionFor,
  setUserPassword,
  signInWithPassword,
  signUpWithPassword,
  type AuthResult,
} from "./auth-users.js";
import { requestAuthLink, sendAuthLink, setPasswordWithLink } from "./auth-links.js";

const QUARTER_HOUR = 15 * 60 * 1000;
const overIpLimit = createRateLimiter(40, QUARTER_HOUR);
const overEmailLimit = createRateLimiter(15, QUARTER_HOUR);

const CHECK_EMAIL = "If that address has an account, we sent it a link. Check your inbox and spam folder.";

type AuthBody = { email?: unknown; password?: unknown; token?: unknown };

/** Applies the limits and reads the body. Returns null when a response was already sent. */
async function readAuthBody(req: http.IncomingMessage, res: http.ServerResponse): Promise<AuthBody | null> {
  const tooMany = () => {
    sendJson(res, 429, {
      ok: false,
      error: "rate_limited",
      message: "Too many attempts. Wait a few minutes and try again.",
    });
    return null;
  };
  if (overIpLimit(clientIp(req))) return tooMany();
  let body: AuthBody;
  try {
    body = (await json(req)) ?? {};
  } catch {
    sendJson(res, 400, { ok: false, error: "invalid_json", message: "Could not read that request." });
    return null;
  }
  const email = normalizeEmail(body.email);
  if (email && overEmailLimit(email)) return tooMany();
  return body;
}

function sendAuthResult(res: http.ServerResponse, result: AuthResult) {
  if (!result.ok) {
    sendJson(res, result.status, { ok: false, error: result.error, message: result.message });
    return;
  }
  sendJson(res, 200, { ok: true, access_token: result.session.access_token, user: result.session.user });
}

export async function handleAuthSignup(req: http.IncomingMessage, res: http.ServerResponse) {
  const body = await readAuthBody(req, res);
  if (!body) return;
  const result = await signUpWithPassword(body.email, body.password);
  if (result.ok && "checkEmail" in result) {
    await sendAuthLink({ id: result.userId, email: result.email }, "first_password");
    sendJson(res, 202, { ok: true, check_email: true, message: CHECK_EMAIL });
    return;
  }
  sendAuthResult(res, result);
}

export async function handleAuthLogin(req: http.IncomingMessage, res: http.ServerResponse) {
  const body = await readAuthBody(req, res);
  if (body) sendAuthResult(res, await signInWithPassword(body.email, body.password));
}

/** POST { email }: password reset, and the first password for people who paid before creating a login. */
export async function handleAuthLink(req: http.IncomingMessage, res: http.ServerResponse) {
  const body = await readAuthBody(req, res);
  if (!body) return;
  if (!normalizeEmail(body.email)) {
    sendJson(res, 400, { ok: false, error: "invalid_email", message: "Enter a valid email." });
    return;
  }
  // Not awaited, so response time does not reveal whether the address has an account.
  void requestAuthLink(body.email).catch((err) =>
    console.warn("[auth] link_request_failed", err instanceof Error ? err.message : err),
  );
  sendJson(res, 200, { ok: true, check_email: true, message: CHECK_EMAIL });
}

/** POST { token, password } from an emailed link, or { password } right after a purchase opened the account. */
export async function handleAuthPassword(req: http.IncomingMessage, res: http.ServerResponse) {
  const body = await readAuthBody(req, res);
  if (!body) return;
  if (!authConfigured()) {
    sendJson(res, 503, { ok: false, error: "auth_not_configured", message: "Sign-in is not configured on the server." });
    return;
  }
  if (body.token) {
    sendAuthResult(res, await setPasswordWithLink(body.token, body.password));
    return;
  }
  const session = await verifyAccessToken(bearerToken(req) ?? "");
  const user = session ? await findUserById(session.sub) : null;
  if (!user) {
    sendJson(res, 401, { ok: false, error: "unauthorized", message: "Sign in first." });
    return;
  }
  if (user.password_hash) {
    sendJson(res, 409, {
      ok: false,
      error: "password_already_set",
      message: "This account already has a password. Use \"Email me a link\" to change it.",
    });
    return;
  }
  const weak = passwordError(body.password);
  if (weak) {
    sendJson(res, 400, { ok: false, error: "weak_password", message: weak });
    return;
  }
  const updated = await setUserPassword(user.id, String(body.password), { verifiedByEmail: false });
  if (!updated) throw new Error("password_update_failed");
  sendAuthResult(res, { ok: true, session: await sessionFor(updated) });
}
