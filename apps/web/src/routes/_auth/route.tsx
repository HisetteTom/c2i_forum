import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { DashboardSkeleton } from "@/features/dashboard/dashboard-skeleton";
import { sessionQueryOptions } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/_auth")({
  pendingComponent: DashboardSkeleton,
  pendingMs: 150,
  component: AuthLayout,
  beforeLoad: async () => {
    const [session, dashboardApi] = await Promise.all([
      queryClient.fetchQuery(sessionQueryOptions),
      import("@/features/dashboard/api"),
    ]);
    if (!session.data) {
      throw redirect({
        to: "/login",
      });
    }

    const role = (session.data.user as { role?: string }).role;
    const isStaff = role === "ADMIN" || role === "TECHNICIAN";
    void queryClient.prefetchQuery(dashboardApi.forumCategoriesQueryOptions(isStaff));
    void queryClient.prefetchQuery(
      dashboardApi.ticketListQueryOptions(dashboardApi.defaultTicketListParams),
    );

    return { session };
  },
});

function AuthLayout() {
  return <Outlet />;
}
