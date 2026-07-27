import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { authClient } from "@/lib/auth-client";

import { buildTicketListUrl, readCategories } from "@/features/dashboard/api";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
  beforeLoad: async () => {
    const categoriesPromise = readCategories(true).catch(() => null);
    const ticketsPromise = fetch(
      buildTicketListUrl({
        activeNav: "all-tickets",
        activeCategory: null,
        searchQuery: "",
        statusFilter: "ALL",
        page: 1,
      }),
      { credentials: "include" },
    ).catch(() => null);

    const session = await authClient.getSession();
    if (!session.data) {
      throw redirect({
        to: "/login",
      });
    }
    return { session, categoriesPromise, ticketsPromise };
  },
});

function AuthLayout() {
  return <Outlet />;
}
