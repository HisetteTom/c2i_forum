import type { Context } from "hono";

type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 503;

// Standard error envelope shared by every route: { error: { code, message } }.
// Generic over the status literal so route handler response types stay precise.
export function jsonError<S extends ErrorStatus>(
  c: Context,
  status: S,
  code: string,
  message: string,
) {
  return c.json({ error: { code, message } }, status);
}
