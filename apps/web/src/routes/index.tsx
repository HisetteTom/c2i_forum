import { createFileRoute, redirect } from "@tanstack/react-router";
import { authClient } from "@/lib/auth-client";
import { HomeComponent } from "@/components/home/home-workspace";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const session = await authClient.getSession();
    throw redirect({ to: session.data ? "/dashboard" : "/login" });
  },
  component: HomeComponent,
});
