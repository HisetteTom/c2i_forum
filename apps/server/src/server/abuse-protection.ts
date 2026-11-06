import type { MiddlewareHandler } from "hono";

export const ABUSE_BODY_LIMITS = {
  auth: 8 * 1024,
  json: 64 * 1024,
  metadata: 8 * 1024,
} as const;

export const ABUSE_RATE_POLICIES = {
  signUp: { limit: 5, windowMs: 10 * 60 * 1000, maxBodyBytes: ABUSE_BODY_LIMITS.auth },
  signIn: { limit: 10, windowMs: 60 * 1000, maxBodyBytes: ABUSE_BODY_LIMITS.auth },
  ticketCreate: { limit: 10, windowMs: 5 * 60 * 1000, maxBodyBytes: ABUSE_BODY_LIMITS.json },
  commentCreate: { limit: 20, windowMs: 5 * 60 * 1000, maxBodyBytes: ABUSE_BODY_LIMITS.json },
  imageAuthorize: { limit: 30, windowMs: 5 * 60 * 1000, maxBodyBytes: ABUSE_BODY_LIMITS.metadata },
  reportCreate: { limit: 10, windowMs: 5 * 60 * 1000, maxBodyBytes: ABUSE_BODY_LIMITS.metadata },
  // Full-text search is the most expensive read; cap it per user.
  ticketSearch: { limit: 30, windowMs: 60 * 1000, maxBodyBytes: 0 },
} as const;

export type AbuseRatePolicy = keyof typeof ABUSE_RATE_POLICIES;
type RateEntry = { startedAt: number; count: number };

const rateLedger = new Map<string, RateEntry>();

function getClientKey(c: Parameters<MiddlewareHandler>[0]) {
  const session = c.get("forumSession") as { user?: { id?: string } } | undefined;
  if (session?.user?.id) return `user:${session.user.id}`;

  const forwarded = c.req.header("x-forwarded-for")?.split(",", 1)[0]?.trim();
  return `ip:${forwarded || c.req.header("x-real-ip")?.trim() || "unknown"}`;
}

function tooLargeResponse(c: Parameters<MiddlewareHandler>[0]) {
  return c.json(
    { error: { code: "REQUEST_TOO_LARGE", message: "Request body is too large" } },
    413,
  );
}

function rateLimitedResponse(c: Parameters<MiddlewareHandler>[0], retryAfter: number) {
  c.header("Retry-After", String(Math.max(1, Math.ceil(retryAfter / 1000))));
  return c.json({ error: { code: "RATE_LIMITED", message: "Request rate limit reached" } }, 429);
}

export function abuseProtection(policyName: AbuseRatePolicy): MiddlewareHandler {
  const policy = ABUSE_RATE_POLICIES[policyName];
  return async (c, next) => {
    if (c.req.method !== "POST") {
      await next();
      return;
    }

    const contentLength = Number(c.req.header("content-length"));
    if (Number.isFinite(contentLength) && contentLength > policy.maxBodyBytes) {
      return tooLargeResponse(c);
    }

    // Content-Length is optional for streamed requests. Clone the request so the route
    // can still parse its body after this bounded safety check.
    if (!Number.isFinite(contentLength)) {
      try {
        const body = await c.req.raw.clone().arrayBuffer();
        if (body.byteLength > policy.maxBodyBytes) return tooLargeResponse(c);
      } catch {
        return tooLargeResponse(c);
      }
    }

    const retryAfter = consumeRate(policyName, c);
    if (retryAfter !== null) return rateLimitedResponse(c, retryAfter);
    await next();
  };
}

/** Returns null if allowed, otherwise ms until the window resets. */
function consumeRate(policyName: AbuseRatePolicy, c: Parameters<MiddlewareHandler>[0]) {
  const policy = ABUSE_RATE_POLICIES[policyName];
  const key = `${policyName}:${getClientKey(c)}`;
  const now = Date.now();
  const current = rateLedger.get(key);
  if (!current || now - current.startedAt >= policy.windowMs) {
    rateLedger.set(key, { startedAt: now, count: 1 });
    return null;
  }
  if (current.count >= policy.limit) return policy.windowMs - (now - current.startedAt);
  current.count += 1;
  return null;
}

/** GET /api/tickets?search=… — must run after requireForumSession (per-user key). */
export const ticketSearchRateLimit: MiddlewareHandler = async (c, next) => {
  if (c.req.method === "GET" && c.req.query("search")?.trim()) {
    const retryAfter = consumeRate("ticketSearch", c);
    if (retryAfter !== null) return rateLimitedResponse(c, retryAfter);
  }
  await next();
};

export const RATE_LIMIT_PRUNE_INTERVAL_MS = 5 * 60 * 1000;
export const RATE_LIMIT_MAX_WINDOW_MS = 15 * 60 * 1000;

export function pruneExpiredRateEntries(
  now = Date.now(),
  maxWindowMs = RATE_LIMIT_MAX_WINDOW_MS,
): number {
  let prunedCount = 0;
  for (const [key, entry] of rateLedger.entries()) {
    if (now - entry.startedAt >= maxWindowMs) {
      rateLedger.delete(key);
      prunedCount += 1;
    }
  }
  return prunedCount;
}

const ratePruneTimer = setInterval(() => {
  pruneExpiredRateEntries();
}, RATE_LIMIT_PRUNE_INTERVAL_MS);
ratePruneTimer.unref?.();

export function getRateLedgerSize(): number {
  return rateLedger.size;
}

export function resetAbuseProtection() {
  rateLedger.clear();
}
