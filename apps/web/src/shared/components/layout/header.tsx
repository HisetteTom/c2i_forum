import { Link, useLocation, useRouterState, useSearch } from "@tanstack/react-router";
import { cn } from "@c2i_forum/ui/lib/utils";

import { authClient, type AuthSessionData } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { C2ILogo } from "./c2i-logo";
import { LanguageToggle } from "./language-toggle";
import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export default function Header() {
  const pathname = useLocation().pathname;
  const { t } = useI18n();
  const sessionFromRoute = useRouterState({
    select: (state): AuthSessionData | undefined => {
      const authMatch = state.matches.find((match) => match.routeId === "/_auth");
      return (authMatch?.context as { session?: { data?: AuthSessionData } } | undefined)?.session
        ?.data;
    },
  });
  const fallbackSession = authClient.useSession();
  const session: AuthSessionData | undefined =
    sessionFromRoute ?? (fallbackSession.data as AuthSessionData | undefined);

  const isPublic = !session?.user || pathname === "/login";
  const search = useSearch({ strict: false }) as { nav?: string };
  const currentNav = search?.nav || "all-tickets";

  const links = [
    { to: "/dashboard", search: { nav: "all-tickets" }, label: t("common.dashboard"), code: "01" },
    { to: "/dashboard", search: { nav: "about-us" }, label: t("nav.aboutUs"), code: "02" },
    { to: "/dashboard", search: { nav: "legal-notice" }, label: t("nav.legalNotice"), code: "03" },
  ] as const;

  const isLinkActive = (code: string) => {
    if (code === "01") return currentNav !== "about-us" && currentNav !== "legal-notice";
    if (code === "02") return currentNav === "about-us";
    if (code === "03") return currentNav === "legal-notice";
    return false;
  };

  return (
    <div className="border-b border-border bg-card/45 backdrop-blur-md">
      <div className="flex flex-row items-center justify-between px-3 py-2 sm:px-6 sm:py-3">
        <div className="flex items-center gap-3 sm:gap-6">
          <Link to="/" className="transition-transform active:scale-[0.96]">
            <C2ILogo />
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-6">
          {!isPublic && (
            <nav className="hidden gap-2 font-sans text-sm font-medium md:flex">
              {links.map(({ to, search: linkSearch, label, code }) => {
                const isActive = isLinkActive(code);
                return (
                  <Link
                    key={code}
                    to={to}
                    search={linkSearch}
                    className={cn(
                      "relative rounded-md border border-transparent px-3 py-1.5 text-muted-foreground transition-[border-color,color,background-color,transform] hover:text-foreground hover:bg-muted/20 active:scale-[0.96]",
                      isActive &&
                        "border-border/60 bg-card/60 text-foreground font-semibold shadow-xs",
                    )}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <LanguageToggle />
            <ModeToggle />
            {!isPublic && <UserMenu session={session} />}
          </div>
        </div>
      </div>
    </div>
  );
}
