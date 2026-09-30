import { createLazyFileRoute } from "@tanstack/react-router";
import { DashboardWorkspace } from "@/features/dashboard/dashboard-workspace";

export const Route = createLazyFileRoute("/_auth/dashboard")({
  component: DashboardWorkspace,
});
