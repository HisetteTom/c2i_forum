import { auth } from "@c2i_forum/auth";
import type { BetterAuthInstance } from "evlog/better-auth";
import { env } from "@c2i_forum/env/server";
import { initLogger } from "evlog";
import { createAuthMiddleware } from "evlog/better-auth";
import { evlog } from "evlog/hono";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { requireForumSession, type AppVariables } from "./session";
import { cleanupQuarantinedImages } from "./image-service";
import { abuseProtection } from "./abuse-protection";

initLogger({ env: { service: "c2i_forum-server" } });
const identifyUser = createAuthMiddleware(auth as BetterAuthInstance, {
  exclude: ["/api/auth/**"],
  maskEmail: true,
});
export const app = new Hono<{ Variables: AppVariables }>();
app.use(evlog());
app.use("*", async (c, next) => {
  await identifyUser(c.get("log"), c.req.raw.headers, c.req.path);
  await next();
});
app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);
app.use("/api/images", requireForumSession);
app.use("/api/images/*", requireForumSession);
app.use("/api/forum/*", requireForumSession);
app.use("/api/tickets", requireForumSession);
app.use("/api/tickets/*", requireForumSession);
app.use("/api/admin", requireForumSession);
app.use("/api/admin/*", requireForumSession);
app.use("/api/auth/sign-up/email", abuseProtection("signUp"));
app.use("/api/auth/sign-in/email", abuseProtection("signIn"));
app.use("/api/tickets", abuseProtection("ticketCreate"));
app.use("/api/tickets/:id/comments", abuseProtection("commentCreate"));
app.use("/api/images/authorize", abuseProtection("imageAuthorize"));
app.use("/api/forum/reports", abuseProtection("reportCreate"));
if (env.NODE_ENV === "production") {
  setInterval(
    () => {
      void cleanupQuarantinedImages().catch((error: unknown) =>
        console.error("IMAGE_CLEANUP_ERROR", error),
      );
    },
    60 * 60 * 1000,
  );
}
export default app;
