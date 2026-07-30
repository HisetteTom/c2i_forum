import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { sessionQueryOptions } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/_auth")({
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

    void queryClient.prefetchQuery(dashboardApi.forumCategoriesQueryOptions);
    void queryClient.prefetchQuery(
      dashboardApi.ticketListQueryOptions(dashboardApi.defaultTicketListParams),
    );

    return { session };
  },
});

function AuthLayout() {
  return <Outlet />;
}
