import type http from "node:http";

export function clientIp(req: http.IncomingMessage): string {
  const one = (value: string | string[] | undefined) => String((Array.isArray(value) ? value[0] : value) ?? "");
  // Cloudflare sets this itself. The first X-Forwarded-For entry can be written by the caller.
  const ip = (one(req.headers["cf-connecting-ip"]) || one(req.headers["x-forwarded-for"])).split(",")[0]?.trim();
  return ip || req.socket.remoteAddress || "unknown";
}

/** Fixed-window limiter kept in memory. Returns true when the key is over its limit. */
export function createRateLimiter(max: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string): boolean => {
    const at = now();
    const row = hits.get(key);
    if (!row || row.reset <= at) {
      if (hits.size > 20_000) for (const [k, v] of hits) if (v.reset <= at) hits.delete(k);
      hits.set(key, { n: 1, reset: at + windowMs });
      return false;
    }
    row.n += 1;
    return row.n > max;
  };
}
