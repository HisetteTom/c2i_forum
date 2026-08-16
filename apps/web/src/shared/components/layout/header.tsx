import { Link, useLocation, useRouterState, useSearch } from "@tanstack/react-router";
import { cn } from "@c2i_forum/ui/lib/utils";

import type { AuthSessionData } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { useTelemetry } from "@/lib/telemetry";
import { C2ILogo } from "./c2i-logo";
import { LanguageToggle } from "./language-toggle";
import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export default function Header() {
  const isPublic = useLocation().pathname === "/login";
  const { t } = useI18n();
  const { isOnline, dbConnected, latencyMs } = useTelemetry();
  const session = useRouterState({
    select: (state): AuthSessionData | undefined => {
      const authMatch = state.matches.find((match) => match.routeId === "/_auth");
      // SAFETY: The /_auth route context provides the auth session query result.
      return (authMatch?.context as { session?: { data?: AuthSessionData } } | undefined)?.session
        ?.data;
    },
  });
  // SAFETY: Dashboard search params optionally contain the active nav identifier.
  const search = useSearch({ strict: false }) as { nav?: string };
  const currentNav = search?.nav || "all-tickets";

  const links = [
    { to: "/dashboard", search: { nav: "all-tickets" }, label: t("common.dashboard"), code: "01" },
    { to: "/dashboard", search: { nav: "about-us" }, label: t("nav.aboutUs"), code: "02" },
    { to: "/dashboard", search: { nav: "legal-notice" }, label: t("nav.legalNotice"), code: "03" },
  ] as const;

  // ponytail: derive active state directly from currentNav to avoid stale activeProps
  const isLinkActive = (code: string) => {
    if (code === "01") return currentNav !== "about-us" && currentNav !== "legal-notice";
    if (code === "02") return currentNav === "about-us";
    if (code === "03") return currentNav === "legal-notice";
    return false;
  };

  return (
    <div className="border-b border-border bg-card/45 backdrop-blur-md">
      <div className="flex flex-row items-center justify-between px-2.5 py-1.5 sm:px-6 sm:py-3">
        <div className="flex items-center gap-6">
          <Link to="/" className="transition-transform active:scale-[0.96]">
            <C2ILogo />
          </Link>
          {!isPublic && (
            <div className="hidden items-center border-l border-border/60 pl-6 font-mono text-xs text-muted-foreground md:flex">
              <span>
                [<span className="font-semibold text-primary">SYS:</span>{" "}
                <span className={isOnline ? "text-[#a6da95]" : "text-destructive"}>
                  {isOnline ? "ONLINE" : "OFFLINE"}
                </span>{" "}
                DB:{" "}
                <span className={dbConnected ? "text-[#a6da95]" : "text-destructive"}>
                  {dbConnected ? "CONNECTED" : "DISCONNECTED"}
                </span>{" "}
                LATENCY:{" "}
                <span className="text-[#7dc4e4]">
                  {latencyMs !== null ? `${latencyMs}ms` : "---"}
                </span>
                ]
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 sm:gap-6">
          {!isPublic && (
            <nav className="hidden gap-4 font-mono text-sm md:flex">
              {links.map(({ to, search: linkSearch, label, code }) => {
                const isActive = isLinkActive(code);
                return (
                  <Link
                    key={code}
                    to={to}
                    search={linkSearch}
                    className={cn(
                      "relative rounded-sm border border-transparent px-3 py-1.5 text-muted-foreground transition-[border-color,color,transform] hover:border-primary/30 hover:text-primary active:scale-[0.96]",
                      isActive &&
                        "border-primary/50 text-primary shadow-[0_0_8px_rgba(245,169,127,0.15)]",
                    )}
                  >
                    <span className="mr-1 text-[10px] text-primary opacity-70">[{code}]</span>
                    {label}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="flex items-center gap-2.5">
            <LanguageToggle />
            <ModeToggle />
            {!isPublic && <UserMenu session={session} />}
          </div>
        </div>
      </div>
    </div>
  );
}
