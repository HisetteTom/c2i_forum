import { useEffect } from "react";
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
  useRouterState,
} from "@tanstack/react-router";

import NotFoundPage from "@/features/information/not-found-page";
import Header from "@/shared/components/layout/header";
import { DeferredToaster } from "@/shared/components/layout/deferred-toaster";
import { HudCursor } from "@/shared/components/hud/hud-cursor";
import { authClient } from "@/lib/auth-client";
import { I18nProvider } from "@/lib/i18n";
import { setUser } from "@/lib/traceway";
import { ThemeProvider } from "@/shared/components/layout/theme-provider";

import "../index.css";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  notFoundComponent: NotFoundPage,
  head: () => ({
    meta: [
      {
        title: "C2I Support Forum - Support Informatique JUNIA",
      },
      {
        name: "description",
        content:
          "Plateforme officielle de support technique et d'entraide informatique du C2I (Club Informatique ISEN) pour les étudiants et personnels de JUNIA à Lille.",
      },
      {
        name: "keywords",
        content:
          "c2i forum junia, c2i junia, forum c2i, support informatique junia, club informatique isen, isen lille, junia lille, salle A817, eduroam junia, wifi junia, helpdesk etudiant",
      },
      {
        property: "og:title",
        content: "C2I Support Forum - Support Informatique JUNIA",
      },
      {
        property: "og:description",
        content:
          "Plateforme officielle de support technique et d'entraide informatique du C2I (Club Informatique ISEN) pour les étudiants et personnels de JUNIA à Lille.",
      },
    ],
  }),
});

function RootComponent() {
  const session = authClient.useSession();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isInformationRoute = pathname === "/about" || pathname === "/legal";
  const hideHeader = isInformationRoute && !session.data?.user;

  useEffect(() => {
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.href = `https://forum.c2i.club${pathname === "/" ? "" : pathname}`;
    }
  }, [pathname]);

  useEffect(() => {
    if (session.data?.user) {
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
          {hideHeader ? (
            <main className="h-svh w-full overflow-hidden bg-background">
              <Outlet />
            </main>
          ) : (
            <div className="grid grid-rows-[auto_1fr] h-svh">
              <Header />
              <main className="min-h-0 overflow-hidden">
                <Outlet />
              </main>
            </div>
          )}
          <HudCursor />
          <DeferredToaster />
        </ThemeProvider>
      </I18nProvider>
    </>
  );
}
