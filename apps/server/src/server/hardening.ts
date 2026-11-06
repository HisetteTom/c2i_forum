import type { MiddlewareHandler } from "hono";
import { z } from "zod";

// Security headers + request correlation IDs (spec: tests/security-headers-defense.test.ts).

const API_CSP = "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'";
// Swagger UI (/ui) loads its pinned, SRI-checked assets from jsDelivr and
// boots with an inline script.
const SWAGGER_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; " +
  "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; img-src 'self' data: https:; " +
  "connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'";

export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next();
  const h = c.res.headers;
  h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  h.set("X-Frame-Options", "DENY");
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
  h.set("Content-Security-Policy", c.req.path.startsWith("/ui") ? SWAGGER_CSP : API_CSP);
};

const CLIENT_REQUEST_ID = /^[\w.:-]{1,128}$/;

// Our standard envelope: { error: { code, message, ...rest } }.
const errorEnvelopeSchema = z.object({
  error: z.looseObject({
    code: z.string(),
    message: z.string(),
    requestId: z.optional(z.string()),
  }),
});

/**
 * Echo (or mint) an `x-request-id` and stamp it into every JSON error
 * envelope `{ error: { code, message } }`, so a user-reported error can be
 * matched to server logs. Only error responses are rewritten.
 */
export const requestIdMiddleware: MiddlewareHandler = async (c, next) => {
  const incoming = c.req.header("x-request-id");
  const requestId = incoming && CLIENT_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  await next();

  c.res.headers.set("x-request-id", requestId);
  if (c.res.status < 400) return;
  if (!c.res.headers.get("content-type")?.includes("application/json")) return;

  const parsed = errorEnvelopeSchema.safeParse(
    await c.res
      .clone()
      .json()
      .catch(() => null),
  );
  if (!parsed.success || parsed.data.error.requestId) return;
  const body = { ...parsed.data, error: { ...parsed.data.error, requestId } };
  const headers = new Headers(c.res.headers);
  headers.delete("content-length");
  c.res = new Response(JSON.stringify(body), { status: c.res.status, headers });
};
