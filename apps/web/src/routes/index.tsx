import { createFileRoute, redirect } from "@tanstack/react-router";
import { sessionQueryOptions } from "@/lib/auth-client";
import { queryClient } from "@/lib/query-client";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await queryClient.fetchQuery(sessionQueryOptions);
    throw redirect({ to: session.data ? "/dashboard" : "/login" });
  },
});
