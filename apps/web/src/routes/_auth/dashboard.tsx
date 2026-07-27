import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { DashboardWorkspace } from "@/features/dashboard/dashboard-workspace";

const dashboardSearchSchema = z.object({
  nav: z.string().optional(),
});

export const Route = createFileRoute("/_auth/dashboard")({
  validateSearch: dashboardSearchSchema,
  component: DashboardWorkspace,
});
