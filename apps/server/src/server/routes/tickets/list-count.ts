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
// Single-flight: when a key expires under load, concurrent requests share one
// query instead of all running the same count(*) at once.
const inFlight = new Map<string, Promise<number>>();
// Bumped on clear so an in-flight query started before a write can't
// repopulate the cache with a pre-write total.
let generation = 0;

export function clearTicketCountCache() {
  generation++;
  publicCountCache.clear();
  inFlight.clear();
}

const isPublic = and(eq(ticket.isVisible, true), eq(ticket.moderationStatus, "APPROVED"))!;

async function runCount(conditions: (SQL | undefined)[], joinCategory: boolean) {
  const base = db.select({ total: count() }).from(ticket);
  const query = joinCategory ? base.innerJoin(category, eq(ticket.categoryId, category.id)) : base;
  const [row] = await query.where(and(...conditions));
  return Number(row?.total ?? 0);
}

function cachedPublicCount(cacheKey: string, filters: (SQL | undefined)[], joinCategory: boolean) {
  const hit = publicCountCache.get(cacheKey);
  if (hit && hit.expiresAt > Date.now()) return Promise.resolve(hit.value);
  const pending = inFlight.get(cacheKey);
  if (pending) return pending;

  const startedAt = generation;
  const promise = runCount([isPublic, ...filters], joinCategory)
    .then((value) => {
      if (startedAt === generation) {
        if (publicCountCache.size >= PUBLIC_COUNT_MAX_KEYS) publicCountCache.clear();
        publicCountCache.set(cacheKey, { value, expiresAt: Date.now() + PUBLIC_COUNT_TTL_MS });
      }
      return value;
    })
    .finally(() => {
      if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
    });
  inFlight.set(cacheKey, promise);
  return promise;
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
