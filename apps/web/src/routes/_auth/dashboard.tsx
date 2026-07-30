import { createFileRoute } from "@tanstack/react-router";
import { DashboardWorkspace } from "@/features/dashboard/dashboard-workspace";

function validateDashboardSearch(search: Record<string, unknown>) {
  return typeof search.nav === "string" ? { nav: search.nav } : {};
}

export const Route = createFileRoute("/_auth/dashboard")({
  validateSearch: validateDashboardSearch,
  component: DashboardWorkspace,
});
