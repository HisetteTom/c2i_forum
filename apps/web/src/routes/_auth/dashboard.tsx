import * as z from "zod/mini";
import { createFileRoute } from "@tanstack/react-router";
import { DashboardSkeleton } from "@/features/dashboard/dashboard-skeleton";
import { DashboardWorkspace } from "@/features/dashboard/dashboard-workspace";

// zod/mini keeps the validator tree-shakeable (this route ships in the entry bundle).
const dashboardSearchSchema = z.object({
  nav: z.optional(z.string()),
  ticketId: z.optional(z.string()),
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
