import { OpenAPIHono } from "@hono/zod-openapi";
import type { AppVariables } from "../../session";
import createTicketRouter from "./create";
import commentsCreateRouter from "./comments-create";
import commentsMutationsRouter from "./comments-mutations";
import ticketStatusRouter from "./status";
import ticketTriageRouter from "./triage";
import ticketSolutionRouter from "./solution";
import ticketReadRouter from "./read";

export const ticketsRouter = new OpenAPIHono<{ Variables: AppVariables }>();

ticketsRouter.route("/", createTicketRouter);
ticketsRouter.route("/", commentsCreateRouter);
ticketsRouter.route("/", commentsMutationsRouter);
ticketsRouter.route("/", ticketStatusRouter);
ticketsRouter.route("/", ticketTriageRouter);
ticketsRouter.route("/", ticketSolutionRouter);
ticketsRouter.route("/", ticketReadRouter);

export default ticketsRouter;
