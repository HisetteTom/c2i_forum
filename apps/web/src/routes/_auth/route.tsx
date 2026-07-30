import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import {
  defaultTicketListParams,
  forumCategoriesQueryOptions,
  ticketListQueryOptions,
} from "@/features/dashboard/api";
import { sessionQueryOptions } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
  beforeLoad: async () => {
    const session = await queryClient.fetchQuery(sessionQueryOptions);
    if (!session.data) {
      throw redirect({
        to: "/login",
      });
    }

    void queryClient.prefetchQuery(forumCategoriesQueryOptions);
    void queryClient.prefetchQuery(ticketListQueryOptions(defaultTicketListParams));

    return { session };
  },
});

function AuthLayout() {
  return <Outlet />;
}
