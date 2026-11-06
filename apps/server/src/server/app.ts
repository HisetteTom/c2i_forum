import { env } from "@c2i_forum/env/server";
import { initLogger } from "evlog";
import { identifyUser } from "evlog/better-auth";
import { evlog } from "evlog/hono";
import { OpenAPIHono } from "@hono/zod-openapi";
import { swaggerUI } from "@hono/swagger-ui";
import { cors } from "hono/cors";
import { requireForumSession, resolveForumSession, type AppVariables } from "./session";
import { cleanupQuarantinedImages } from "./image-service";
import { abuseProtection, ticketSearchRateLimit } from "./abuse-protection";
import { requestIdMiddleware, securityHeaders } from "./hardening";
import { initTelemetry, captureException, telemetryMiddleware } from "./telemetry";
import { systemRouter } from "./routes/system";
import { categoriesRouter } from "./routes/categories";
import { imagesRouter } from "./routes/images";
import { notificationsRouter } from "./routes/notifications";
import { reportsRouter } from "./routes/reports";
import { moderationRouter } from "./routes/moderation";
import { reportResolutionRouter } from "./routes/report-resolution";
import { ticketsRouter } from "./routes/tickets";
import { clearTicketCountCache } from "./routes/tickets/list-count";

initTelemetry();
initLogger({ env: { service: "c2i_forum-server" } });
export const app = new OpenAPIHono<{ Variables: AppVariables }>();

app.onError((err, c) => {
  captureException(err);
  return c.json(
    { error: { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" } },
    500,
  );
});

app.notFound((c) => {
  return c.json(
    {
      error: {
        code: "ROUTE_NOT_FOUND",
        message: `Cannot ${c.req.method} ${c.req.path}`,
      },
    },
    404,
  );
});

// No app-level compression: Caddy compresses (zstd/gzip) at the edge in prod.
// Compressing here burned CPU on the single Bun thread and stopped Caddy from
// using zstd.
app.use(requestIdMiddleware);
app.use(securityHeaders);
app.use(telemetryMiddleware);
app.use(evlog());
// Resolve the session ONCE per request and share it with the logger and with
// requireForumSession. Previously evlog's auth middleware and
// requireForumSession each called auth.api.getSession, i.e. two session +
// two user queries per API request.
app.use("*", async (c, next) => {
  const log = c.get("log");
  if (!c.req.path.startsWith("/api/auth/") && c.req.raw.headers.has("cookie")) {
    const start = Date.now();
    try {
      const session = await resolveForumSession(c);
      const identified = session
        ? identifyUser(log, session as Parameters<typeof identifyUser>[1], { maskEmail: true })
        : false;
      log.set({ auth: { resolvedIn: Date.now() - start, identified } });
    } catch {
      log.set({ auth: { resolvedIn: Date.now() - start, identified: false, error: true } });
    }
  }
  await next();
});
app.use(
  "/*",
  cors({
    origin: (origin) => {
      if (!origin) return env.CORS_ORIGIN;
      if (origin === env.CORS_ORIGIN) return origin;
      if (
        env.NODE_ENV === "development" &&
        (origin === "https://c2i-forum.localhost" ||
          origin === "http://localhost:3001" ||
          origin.endsWith(".localhost"))
      ) {
        return origin;
      }
      return env.CORS_ORIGIN;
    },
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "traceparent", "baggage", "X-Requested-With"],
    credentials: true,
  }),
);

const swaggerOptions = {
  url: "/doc",
  title: "C2I Forum API Docs",
  manuallySwaggerUIHtml: () => `
    <div id="swagger-ui"></div>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.32.14/swagger-ui.css" integrity="sha384-fgyWYkUAamzuI8mJFu/xpRP0JWCJRwkwUwsYDoOYVHUJ8NQE5cENn8ib3ppwFFSX" crossorigin="anonymous" />
    <style>
      body {
        margin: 0;
        background-color: #1e2030 !important;
        color: #cad3f5 !important;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .swagger-ui, .swagger-ui * {
        color: #cad3f5 !important;
      }
      .swagger-ui .info .title,
      .swagger-ui .info h1,
      .swagger-ui .info h2,
      .swagger-ui .info h3,
      .swagger-ui .info p,
      .swagger-ui .info li,
      .swagger-ui .info a,
      .swagger-ui .opblock-tag,
      .swagger-ui .opblock .opblock-summary-path,
      .swagger-ui .opblock .opblock-summary-path span,
      .swagger-ui .opblock .opblock-summary-description,
      .swagger-ui .opblock-description-wrapper p,
      .swagger-ui .parameter__name,
      .swagger-ui .parameter__type,
      .swagger-ui .parameter__in,
      .swagger-ui .response-col_status,
      .swagger-ui table thead tr th,
      .swagger-ui table thead tr td,
      .swagger-ui .model-title,
      .swagger-ui .model,
      .swagger-ui .prop-type,
      .swagger-ui label,
      .swagger-ui .tab li {
        color: #cad3f5 !important;
      }
      .swagger-ui .info .title {
        color: #f5a97f !important;
      }
      .swagger-ui .opblock-tag {
        color: #f5a97f !important;
        border-bottom: 1px solid #363a4f !important;
      }
      .swagger-ui .opblock .opblock-summary-description {
        color: #b8c0e0 !important;
      }
      .swagger-ui .scheme-container {
        background: #24273a !important;
        box-shadow: none !important;
      }
      .swagger-ui .opblock {
        background-color: #24273a !important;
        border-color: #363a4f !important;
      }
      .swagger-ui .opblock .opblock-section-header {
        background: #363a4f !important;
      }
      .swagger-ui select,
      .swagger-ui input[type=text],
      .swagger-ui textarea {
        background-color: #363a4f !important;
        color: #cad3f5 !important;
        border: 1px solid #5b6078 !important;
      }
      .swagger-ui .opblock.opblock-get {
        border-color: #8aadf4 !important;
        background: rgba(138, 173, 244, 0.1) !important;
      }
      .swagger-ui .opblock.opblock-get .opblock-summary-method {
        background: #8aadf4 !important;
        color: #181926 !important;
        font-weight: bold;
      }
      .swagger-ui .opblock.opblock-post {
        border-color: #a6da95 !important;
        background: rgba(166, 218, 149, 0.1) !important;
      }
      .swagger-ui .opblock.opblock-post .opblock-summary-method {
        background: #a6da95 !important;
        color: #181926 !important;
        font-weight: bold;
      }
      .swagger-ui .opblock.opblock-patch {
        border-color: #f5a97f !important;
        background: rgba(245, 169, 127, 0.1) !important;
      }
      .swagger-ui .opblock.opblock-patch .opblock-summary-method {
        background: #f5a97f !important;
        color: #181926 !important;
        font-weight: bold;
      }
      .swagger-ui .opblock.opblock-delete {
        border-color: #ed8796 !important;
        background: rgba(237, 135, 150, 0.1) !important;
      }
      .swagger-ui .opblock.opblock-delete .opblock-summary-method {
        background: #ed8796 !important;
        color: #181926 !important;
        font-weight: bold;
      }
      .swagger-ui .btn {
        color: #cad3f5 !important;
        border-color: #f5a97f !important;
        background-color: #363a4f !important;
      }
      .swagger-ui .btn.execute {
        background-color: #f5a97f !important;
        color: #181926 !important;
        font-weight: bold;
      }
      .swagger-ui .microlight,
      .swagger-ui pre {
        background-color: #181926 !important;
        color: #cad3f5 !important;
      }
    </style>
    <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.32.14/swagger-ui-bundle.js" integrity="sha384-Dt83RhU85ZmX7werw9uTFCzmauXUoSyx3pdzTQMABtsnFmooJy4Vz9/ACh7n5m1A" crossorigin="anonymous"></script>
    <script>
      window.onload = () => {
        window.ui = SwaggerUIBundle({
          dom_id: '#swagger-ui',
          url: '/doc'
        });
      };
    </script>
  `,
};

// Serve the interactive Swagger UI dashboard
app.get("/ui", swaggerUI(swaggerOptions));
app.get("/ui/*", swaggerUI(swaggerOptions));
app.doc("/doc", {
  openapi: "3.0.0",
  info: {
    title: "C2I Forum API",
    version: "1.0.0",
    description: "C2I Forum Interactive API Documentation",
  },
});
// Ticket / moderation mutations may change list totals. Comment writes never
// do (they don't touch ticket visibility, status or category), and they're the
// most frequent write — clearing on them made the cache useless under load.
app.use("/api/*", async (c, next) => {
  await next();
  if (
    c.req.method !== "GET" &&
    c.res.status < 400 &&
    (c.req.path.startsWith("/api/tickets") || c.req.path.startsWith("/api/admin")) &&
    !c.req.path.includes("/comments")
  ) {
    clearTicketCountCache();
  }
});
app.use("/api/images", requireForumSession);
app.use("/api/images/*", async (c, next) => {
  const path = c.req.path;
  if (path.endsWith("/upload") || path.endsWith("/content")) {
    const token = c.req.query("token");
    if (token) {
      return next();
    }
  }
  return requireForumSession(c, next);
});
app.use("/api/forum/*", requireForumSession);
app.use("/api/notifications", requireForumSession);
app.use("/api/notifications/*", requireForumSession);
app.use("/api/tickets", requireForumSession);
app.use("/api/tickets", ticketSearchRateLimit);
app.use("/api/tickets/*", requireForumSession);
app.use("/api/admin", requireForumSession);
app.use("/api/admin/*", requireForumSession);
app.use("/api/auth/sign-up/email", abuseProtection("signUp"));
app.use("/api/auth/sign-in/email", abuseProtection("signIn"));
app.use("/api/tickets", abuseProtection("ticketCreate"));
app.use("/api/tickets/:id/comments", abuseProtection("commentCreate"));
app.use("/api/images/authorize", abuseProtection("imageAuthorize"));
app.use("/api/forum/reports", abuseProtection("reportCreate"));

// Explicitly mount domain routers
app.route("/", systemRouter);
app.route("/", categoriesRouter);
app.route("/", imagesRouter);
app.route("/", notificationsRouter);
app.route("/", reportsRouter);
app.route("/", moderationRouter);
app.route("/", reportResolutionRouter);
app.route("/", ticketsRouter);

if (env.NODE_ENV === "production") {
  setInterval(
    () => {
      cleanupQuarantinedImages().catch((cause: unknown) => {
        captureException(cause instanceof Error ? cause : new Error(String(cause)));
      });
    },
    60 * 60 * 1000,
  );
}
export default app;
