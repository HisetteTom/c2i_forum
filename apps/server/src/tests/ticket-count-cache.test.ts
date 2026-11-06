import { beforeEach, describe, expect, test, vi } from "vitest";
import app from "../index";
import { clearTicketCountCache, countVisibleTickets } from "../server/routes/tickets/list-count";
import { cookieFrom, db, headers, origin, resetDatabase, signUp, sql } from "./test-utils";
import { createCategory, createStaffCookie } from "./ticket-fixtures";

beforeEach(async () => {
  await resetDatabase();
  clearTicketCountCache();
});

async function createTicket(cookie: string, title: string) {
  const response = await app.request("/api/tickets", {
    method: "POST",
    headers: { ...headers, cookie },
    body: JSON.stringify({ title, body: `${title} body text`, categorySlug: "networking" }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { ticket: { id: string } }).ticket.id;
}

async function totalCount(cookie: string) {
  const response = await app.request("/api/tickets", { headers: { origin, cookie } });
  expect(response.status).toBe(200);
  return ((await response.json()) as { totalCount: number }).totalCount;
}

describe("ticket list count cache", () => {
  test("comment writes keep the cached public total; ticket writes clear it", async () => {
    await createCategory(await createStaffCookie(), "networking");
    const author = cookieFrom(await signUp("count-author@junia.com"));
    const reader = cookieFrom(await signUp("count-reader@junia.com"));
    const first = await createTicket(author, "Count cache first");
    const second = await createTicket(author, "Count cache second");

    expect(await totalCount(reader)).toBe(2);

    // Change visibility behind the API's back: only an explicit clear (or the
    // TTL) may reveal it.
    await db.execute(sql`UPDATE "ticket" SET is_visible = false WHERE id = ${second}`);
    const comment = await app.request(`/api/tickets/${first}/comments`, {
      method: "POST",
      headers: { ...headers, cookie: reader },
      body: JSON.stringify({ body: "Same issue here" }),
    });
    expect(comment.status).toBe(201);
    expect(await totalCount(reader)).toBe(2);

    await createTicket(author, "Count cache third");
    expect(await totalCount(reader)).toBe(2); // first + third
  });

  test("concurrent misses share one public count query", async () => {
    const select = vi.spyOn(db, "select");
    const input = {
      viewerId: "00000000-0000-4000-8000-000000000001",
      visibility: sql`true`,
      filters: [],
      filterKey: "single-flight",
      joinCategory: false,
      exact: false,
    };
    const totals = await Promise.all(Array.from({ length: 5 }, () => countVisibleTickets(input)));
    expect(totals).toEqual([0, 0, 0, 0, 0]);
    // 1 shared public count + 5 per-viewer own-hidden counts.
    expect(select).toHaveBeenCalledTimes(6);
    select.mockRestore();
  });
});
