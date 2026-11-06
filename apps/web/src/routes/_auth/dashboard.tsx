import { createFileRoute } from "@tanstack/react-router";
import { DashboardSkeleton } from "@/features/dashboard/dashboard-skeleton";
import { DashboardWorkspace } from "@/features/dashboard/dashboard-workspace";

type DashboardSearch = { nav?: string; ticketId?: string };

// Plain validator: keeps zod out of the route tree that ships in the entry bundle.
function parseDashboardSearch(search: Record<string, unknown>): DashboardSearch {
  const result: DashboardSearch = {};
  if (typeof search.nav === "string") result.nav = search.nav;
  if (typeof search.ticketId === "string") result.ticketId = search.ticketId;
  return result;
}

export const Route = createFileRoute("/_auth/dashboard")({
  pendingComponent: DashboardSkeleton,
  pendingMs: 150,
  validateSearch: parseDashboardSearch,
  head: () => ({
    meta: [
      {
        title: "Tickets Dashboard — C2I Forum",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://forum.c2i.club/dashboard",
      },
    ],
  }),
  component: DashboardWorkspace,
});
