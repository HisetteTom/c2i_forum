import app from "./server/app";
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

export default app;
