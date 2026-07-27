import app from "./server/app";
import { db } from "@c2i_forum/db";
import { sql } from "drizzle-orm";
import "./server/routes/images";
import "./server/routes/bootstrap";
import "./server/routes/system";
import "./server/routes/categories";
import "./server/routes/reports";
import "./server/routes/moderation";
import "./server/routes/report-resolution";
import "./server/routes/tickets/create";
import "./server/routes/tickets/comments-create";
import "./server/routes/tickets/comments-mutations";
import "./server/routes/tickets/status";
import "./server/routes/tickets/solution";
import "./server/routes/tickets/read";

app.get("/", (c) => c.text("OK"));

app.get("/healthz", (c) => c.json({ status: "ok" }));

// Warm up database connection pool asynchronously on server startup
void db
  .execute(sql`SELECT 1`)
  .then(() => {
    lastDbCheckTime = Date.now();
    lastDbCheckSuccess = true;
  })
  .catch((err) => {
    console.error("Database pool warmup failed:", err);
  });

let lastDbCheckTime = 0;
let lastDbCheckSuccess = true;
const DB_CACHE_TTL_MS = 5000;

app.get("/readyz", async (c) => {
  const now = Date.now();
  if (now - lastDbCheckTime < DB_CACHE_TTL_MS) {
    return c.json(
      { status: lastDbCheckSuccess ? "ready" : "not_ready" },
      lastDbCheckSuccess ? 200 : 503,
    );
  }

  try {
    await db.execute(sql`select 1`);
    lastDbCheckTime = now;
    lastDbCheckSuccess = true;
    return c.json({ status: "ready" });
  } catch {
    lastDbCheckTime = now;
    lastDbCheckSuccess = false;
    return c.json({ status: "not_ready" }, 503);
  }
});

export default app;
