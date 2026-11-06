import { db } from "@c2i_forum/db";
import { ticket } from "@c2i_forum/db/schema/ticket";
import { category } from "@c2i_forum/db/schema/category";
import { and, count, eq, not, type SQL } from "drizzle-orm";

// Ticket list totals.
//
// For non-admins a ticket is visible if it is public (visible + approved) OR
// authored by the viewer. Those two sets partition cleanly:
//   total = publicCount(filters)                      — identical for every viewer
//         + count(own AND NOT public AND filters)     — tiny, uses the author index
// The public part is cached for a few seconds, which removes the
// `count(*)` that was the single most expensive statement under load
// (an OR over the whole table on every feed request).

const PUBLIC_COUNT_TTL_MS = 5_000;
const PUBLIC_COUNT_MAX_KEYS = 500;
const publicCountCache = new Map<string, { value: number; expiresAt: number }>();

export function clearTicketCountCache() {
  publicCountCache.clear();
}

const isPublic = and(eq(ticket.isVisible, true), eq(ticket.moderationStatus, "APPROVED"))!;

async function runCount(conditions: (SQL | undefined)[], joinCategory: boolean) {
  const base = db.select({ total: count() }).from(ticket);
  const query = joinCategory ? base.innerJoin(category, eq(ticket.categoryId, category.id)) : base;
  const [row] = await query.where(and(...conditions));
  return Number(row?.total ?? 0);
}

async function cachedPublicCount(
  cacheKey: string,
  filters: (SQL | undefined)[],
  joinCategory: boolean,
) {
  const now = Date.now();
  const hit = publicCountCache.get(cacheKey);
  if (hit && hit.expiresAt > now) return hit.value;
  const value = await runCount([isPublic, ...filters], joinCategory);
  if (publicCountCache.size >= PUBLIC_COUNT_MAX_KEYS) publicCountCache.clear();
  publicCountCache.set(cacheKey, { value, expiresAt: now + PUBLIC_COUNT_TTL_MS });
  return value;
}

export async function countVisibleTickets(input: {
  viewerId: string;
  /** Exact visibility condition used by the list query (admins, `mine`). */
  visibility: SQL;
  /** Filters other than visibility (status, category, search, mine). */
  filters: (SQL | undefined)[];
  /** Stable description of `filters`, used as the public-count cache key. */
  filterKey: string;
  joinCategory: boolean;
  exact: boolean;
}) {
  if (input.exact) {
    return runCount([input.visibility, ...input.filters], input.joinCategory);
  }
  const [publicTotal, ownHidden] = await Promise.all([
    cachedPublicCount(input.filterKey, input.filters, input.joinCategory),
    runCount(
      [eq(ticket.authorId, input.viewerId), not(isPublic), ...input.filters],
      input.joinCategory,
    ),
  ]);
  return publicTotal + ownHidden;
}
