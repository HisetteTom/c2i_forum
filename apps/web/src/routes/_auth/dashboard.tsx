import { z } from "zod";
import { createFileRoute } from "@tanstack/react-router";
import { DashboardSkeleton } from "@/features/dashboard/dashboard-skeleton";
import { DashboardWorkspace } from "@/features/dashboard/dashboard-workspace";

const dashboardSearchSchema = z.object({
  nav: z.string().optional(),
  ticketId: z.string().optional(),
});

export const Route = createFileRoute("/_auth/dashboard")({
  pendingComponent: DashboardSkeleton,
  pendingMs: 150,
  validateSearch: (search) => dashboardSearchSchema.parse(search),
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
