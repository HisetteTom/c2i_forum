import { beforeEach, describe, expect, test } from "vitest";
import app from "../index";
import { shouldHoldContent } from "../server/abuse-config";
import {
  getRateLedgerSize,
  pruneExpiredRateEntries,
  RATE_LIMIT_MAX_WINDOW_MS,
  resetAbuseProtection,
} from "../server/abuse-protection";
import { db, headers, signUp, cookieFrom, resetDatabase } from "./test-utils";
import { createCategory, createStaffCookie } from "./ticket-fixtures";

beforeEach(resetDatabase);

describe("local abuse protection", () => {
  test("uses a bilingual filter with accent and obfuscation normalization", () => {
    expect(shouldHoldContent("Merdé détecté")).toBe(true);
    expect(shouldHoldContent("f.u.c.k this")).toBe(true);
    expect(shouldHoldContent("This is a shitake mushroom")).toBe(false);
    expect(shouldHoldContent("class configuration")).toBe(false);
  });

  test("returns a stable rate-limit response for sign-up bursts", async () => {
    for (let index = 0; index < 5; index += 1) {
      const response = await signUp(`burst-${index}@junia.com`);
      expect(response.status).toBe(200);
    }

    const limited = await signUp("burst-limited@junia.com");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toEqual(expect.any(String));
    await expect(limited.json()).resolves.toEqual({
      error: { code: "RATE_LIMITED", message: "Request rate limit reached" },
    });
  });

  test("rejects an oversized declared Content-Length before reading the body", async () => {
    const cookie = await createStaffCookie();
    const response = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie, "content-length": "70000" },
      body: JSON.stringify({ title: "Too large", body: "small", categorySlug: "networking" }),
    });
    expect(response.status).toBe(413);
  });

  test("rejects oversized JSON before ticket creation", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    const studentCookie = cookieFrom(await signUp("large-ticket@junia.com"));
    const response = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({
        title: "Large request",
        body: "x".repeat(70_000),
        categorySlug: "networking",
      }),
    });

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: { code: "REQUEST_TOO_LARGE", message: "Request body is too large" },
    });
    const rows = await db.query.ticket.findMany();
    expect(rows).toHaveLength(0);
  });

  test("rejects duplicate Ticket and Comment submissions without blocking distinct content", async () => {
    const adminCookie = await createStaffCookie();
    await createCategory(adminCookie, "networking");
    const studentCookie = cookieFrom(await signUp("duplicate-user@junia.com"));
    const ticketPayload = {
      title: "Repeated request",
      body: "The same useful diagnostic.",
      categorySlug: "networking",
    };
    const firstTicket = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify(ticketPayload),
    });
    const secondTicket = await app.request("/api/tickets", {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify(ticketPayload),
    });
    // SAFETY: Ticket creation endpoint returns JSON with ticket object containing id.
    const firstBody = (await firstTicket.json()) as { ticket: { id: string } };

    const firstComment = await app.request(`/api/tickets/${firstBody.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "Repeated reply." }),
    });
    const secondComment = await app.request(`/api/tickets/${firstBody.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "Repeated reply." }),
    });
    const distinctComment = await app.request(`/api/tickets/${firstBody.ticket.id}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: studentCookie },
      body: JSON.stringify({ body: "A different reply." }),
    });

    expect(firstTicket.status).toBe(201);
    expect(secondTicket.status).toBe(409);
    expect(firstComment.status).toBe(201);
    expect(secondComment.status).toBe(409);
    expect(distinctComment.status).toBe(201);
  });

  test("prunes expired rate-limit ledger entries older than max retention window", async () => {
    resetAbuseProtection();
    const response = await signUp("prune-test@junia.com");
    expect(response.status).toBe(200);
    expect(getRateLedgerSize()).toBeGreaterThan(0);

    // Prune with current time should not evict fresh entry
    const prunedNow = pruneExpiredRateEntries(Date.now());
    expect(prunedNow).toBe(0);
    expect(getRateLedgerSize()).toBeGreaterThan(0);

    // Prune with time past the 15-minute window should evict the entry
    const futureTime = Date.now() + RATE_LIMIT_MAX_WINDOW_MS + 1000;
    const prunedFuture = pruneExpiredRateEntries(futureTime);
    expect(prunedFuture).toBeGreaterThan(0);
    expect(getRateLedgerSize()).toBe(0);
  });
});
