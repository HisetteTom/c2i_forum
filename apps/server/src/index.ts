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

app.get("/readyz", async (c) => {
  try {
    await db.execute(sql`select 1`);
    return c.json({ status: "ready" });
  } catch {
    return c.json({ status: "not_ready" }, 503);
  }
});

export default app;
