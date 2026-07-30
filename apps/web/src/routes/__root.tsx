import { HeadContent, Outlet, createRootRouteWithContext } from "@tanstack/react-router";

import Header from "@/shared/components/layout/header";
import { I18nProvider } from "@/lib/i18n";
import DeferredToaster from "@/shared/components/layout/deferred-toaster";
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
    links: [
      {
        rel: "icon",
        href: "/favicon.svg",
        type: "image/svg+xml",
      },
    ],
  }),
});

function RootComponent() {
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
          <DeferredToaster />
        </ThemeProvider>
      </I18nProvider>
    </>
  );
}
