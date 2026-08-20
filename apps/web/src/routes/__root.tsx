import { useEffect } from "react";
import { Toaster } from "@c2i_forum/ui/components/sonner";
import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";

import Header from "@/shared/components/layout/header";
import { authClient } from "@/lib/auth-client";
import { I18nProvider } from "@/lib/i18n";
import { setUser } from "@/lib/sentry";
import { ThemeProvider } from "@/shared/components/layout/theme-provider";

import "../index.css";

export interface RouterAppContext {}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootComponent,
  head: () => ({
    meta: [
      {
        title: "c2i_forum",
      },
      {
        name: "description",
        content: "c2i_forum is a web application",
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
          <Toaster richColors />
        </ThemeProvider>
      </I18nProvider>
    </>
  );
}
