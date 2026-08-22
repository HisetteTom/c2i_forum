import { useEffect } from "react";
import { Toaster } from "@c2i_forum/ui/components/sonner";
import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";

import NotFoundPage from "@/features/information/not-found-page";
import Header from "@/shared/components/layout/header";
import { HudCursor } from "@/shared/components/hud/hud-cursor";
import { authClient } from "@/lib/auth-client";
import { I18nProvider } from "@/lib/i18n";
import { setUser } from "@/lib/sentry";
import { ThemeProvider } from "@/shared/components/layout/theme-provider";

import "../index.css";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  notFoundComponent: NotFoundPage,
  head: () => ({
    meta: [
      {
        title: "C2I Support Forum — Club Informatique ISEN Junia",
      },
      {
        name: "description",
        content:
          "Official technical support platform of C2I for ISEN and Junia students and staff.",
      },
      {
        name: "keywords",
        content:
          "C2I, ISEN, Junia, support, forum, informatique, IT helpdesk, tickets, student tech support",
      },
      {
        property: "og:title",
        content: "C2I Support Forum — Club Informatique ISEN Junia",
      },
      {
        property: "og:description",
        content:
          "Official technical support platform of C2I for ISEN and Junia students and staff.",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://forum.c2i-isen.fr",
      },
    ],
  }),
});

function RootComponent() {
  const session = authClient.useSession();

  useEffect(() => {
    if (session.data?.user) {
      // SAFETY: Better-Auth user model exposes optional role on authenticated users.
      const userRole = (session.data.user as { role?: string }).role;
      setUser({
        id: session.data.user.id,
        email: session.data.user.email,
        username: session.data.user.name,
        role: userRole,
      });
    } else if (!session.isPending) {
      setUser(null);
    }
  }, [session.data?.user, session.isPending]);

  return (
    <>
      <HeadContent />
      <I18nProvider>
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          disableTransitionOnChange
          storageKey="vite-ui-theme"
        >
          <div className="grid grid-rows-[auto_1fr] h-svh">
            <Header />
            <main className="min-h-0 overflow-hidden">
              <Outlet />
            </main>
          </div>
          <HudCursor />
          <Toaster richColors />
        </ThemeProvider>
      </I18nProvider>
    </>
  );
}
